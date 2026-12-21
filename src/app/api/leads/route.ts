import { NextResponse } from "next/server";
import { z } from "zod";
import { sendReportEmail } from "@/lib/email/report-email";
import { defaultStore } from "@/lib/intake/guard";
import {
  LEAD_LIMITS,
  LEAD_RATE_LIMIT,
  LEAD_REPORT_LIMIT,
  MAX_LEAD_BODY_BYTES,
  SPEND_BAND_VALUES,
} from "@/lib/leads";
import { getReport, isValidReportId } from "@/lib/reports";

/**
 * POST /api/leads: store a lead for an already-saved report and email it the
 * public report link.
 *
 * - Totals in the email come from the stored snapshot (getReport), never from the body.
 * - Personal details go only to the `leads` table. `reports` never sees them.
 * - Idempotent per (report_id, lower(email)): the unique index makes a repeat
 *   submission update the same row. An email that was already sent is not sent
 *   again. A failed one stays retryable.
 * - Before sending, the row is atomically claimed ('sending'), so two
 *   simultaneous requests cannot both send.
 *
 * Needs the additive column from the migration:
 *   ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_attempted_at TIMESTAMPTZ;
 *
 * Rate limiting uses the shared in-memory store: per server instance, so on
 * serverless it is a best-effort brake until it moves to a durable store.
 */

const noControlChars = (v: string) => [...v].every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .refine(noControlChars, `${label} contains invalid characters.`)
    .nullish()
    .transform((v) => (v ? v : null));

const bodySchema = z.strictObject({
  reportId: z.string().refine(isValidReportId, "That report link is not valid."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(LEAD_LIMITS.email, "Enter a valid email address.")
    .pipe(z.email({ error: "Enter a valid email address." })),
  company: optionalText(LEAD_LIMITS.company, "Company"),
  role: optionalText(LEAD_LIMITS.role, "Role"),
  monthlySpendBand: z.enum(SPEND_BAND_VALUES, { error: "Choose a monthly spend range." }),
  /** Honeypot: a real visitor never sees or fills this. */
  website: z.string().max(200).optional(),
});

function fail(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ ok: false, code, message }, { status, headers });
}

function ok(status: "sent" | "already_sent" | "in_progress") {
  return NextResponse.json({ ok: true, status });
}

/** Read the body, giving up as soon as it exceeds the limit. Returns null if too large. */
async function readLimited(request: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function getSql() {
  const { sql } = await import("@/lib/db");
  return sql;
}

/** Log the error type only: never the body, the address or database details. */
const logName = (what: string, err: unknown) =>
  console.error(`${what}:`, err instanceof Error ? err.name : "unknown");

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (defaultStore.hit(`leads:ip:${ip}`, Date.now(), LEAD_RATE_LIMIT.windowMs) > LEAD_RATE_LIMIT.max) {
    return fail(429, "rate_limited", "Too many requests. Please wait a few minutes and try again.", {
      "Retry-After": String(Math.ceil(LEAD_RATE_LIMIT.windowMs / 1000)),
    });
  }

  const text = await readLimited(request, MAX_LEAD_BODY_BYTES);
  if (text === null) return fail(413, "too_large", "That request is too large.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "bad_request", "That request could not be read.");
  }

  const input = bodySchema.safeParse(body);
  if (!input.success) {
    return fail(400, "invalid_input", input.error.issues[0]?.message ?? "Invalid input.");
  }
  const { reportId, email, company, role, monthlySpendBand, website } = input.data;

  // Honeypot filled: pretend success, do nothing.
  if (website) return ok("sent");

  let stored;
  try {
    stored = await getReport(reportId);
  } catch (err) {
    logName("lead report lookup failed", err);
    return fail(503, "storage_unavailable", "We couldn't process that right now. Please try again shortly.");
  }
  if (!stored) return fail(404, "report_not_found", "We couldn't find that report.");

  if (
    defaultStore.hit(`leads:report:${reportId}`, Date.now(), LEAD_REPORT_LIMIT.windowMs) >
    LEAD_REPORT_LIMIT.max
  ) {
    return fail(429, "rate_limited", "Too many requests for this report. Please try again later.", {
      "Retry-After": String(Math.ceil(LEAD_REPORT_LIMIT.windowMs / 1000)),
    });
  }

  // 1. Store the lead (or find the existing one) and claim the right to send.
  let leadId: string;
  try {
    const sql = await getSql();
    const rows = await sql`
      INSERT INTO leads (report_id, email, company, role, monthly_spend_band)
      VALUES (${reportId}, ${email}, ${company}, ${role}, ${monthlySpendBand})
      ON CONFLICT (report_id, LOWER(email)) DO UPDATE SET
        company = COALESCE(EXCLUDED.company, leads.company),
        role = COALESCE(EXCLUDED.role, leads.role),
        monthly_spend_band = EXCLUDED.monthly_spend_band
      RETURNING id, email_status
    `;
    const lead = rows[0] as { id: string; email_status: string } | undefined;
    if (!lead) throw new Error("no lead row");
    if (lead.email_status === "sent") return ok("already_sent");

    const claimed = await sql`
      UPDATE leads
      SET email_status = 'sending', email_attempted_at = NOW()
      WHERE id = ${lead.id}::uuid
        AND (
          email_status IN ('pending', 'failed')
          OR (email_status = 'sending' AND email_attempted_at < NOW() - INTERVAL '2 minutes')
        )
      RETURNING id
    `;
    if (claimed.length === 0) return ok("in_progress");
    leadId = lead.id;
  } catch (err) {
    logName("lead save failed", err);
    return fail(503, "storage_unavailable", "We couldn't save your details right now. Please try again shortly.");
  }

  // 2. Send the email from the stored snapshot. The lead is kept either way.
  const setStatus = async (status: "sent" | "failed") => {
    const sql = await getSql();
    await sql`UPDATE leads SET email_status = ${status} WHERE id = ${leadId}::uuid`;
  };

  try {
    await sendReportEmail({ to: email, company, reportId, report: stored.report });
  } catch (err) {
    logName("report email failed", err);
    try {
      await setStatus("failed");
    } catch (statusErr) {
      logName("lead status update failed", statusErr);
    }
    return fail(
      502,
      "email_failed",
      "We saved your details but couldn't send the email. Please try again.",
    );
  }

  try {
    await setStatus("sent");
  } catch (err) {
    // The email did go out. A stale 'sending' row only becomes retryable after two minutes.
    logName("lead status update failed", err);
  }
  return ok("sent");
}
