import { NextResponse } from "next/server";
import { z } from "zod";
import { UnpricedModelError, analyzeWorkloads } from "@/lib/engine";
import { defaultStore } from "@/lib/intake/guard";
import { MAX_BODY_BYTES, REPORT_RATE_LIMIT, saveReport } from "@/lib/reports";
import { MAX_WORKLOADS } from "@/lib/workload/ops";
import type { WorkloadDraft } from "@/lib/workload/types";
import { validateAll } from "@/lib/workload/validate";

/**
 * POST /api/reports: validate workloads, recalculate on the server, store a
 * public snapshot in Neon, return its share URL.
 *
 * Never trusts the browser for results: only the raw workload inputs are read
 * from the body; every total comes from the server's own analyzeWorkloads().
 *
 * Rate limiting uses the same in-memory store as the AI intake. That is
 * per server instance, so on serverless it is a best-effort brake and not a
 * guarantee; a durable limiter (Upstash/Vercel KV, or a table in Neon) is the
 * production fix.
 */

/**
 * `strictObject` rejects unknown keys, so an `email`, `company` or any other
 * extra field in the request is refused instead of silently ignored.
 * Value ranges are enforced afterwards by the shared validateAll().
 */
const workloadSchema = z.strictObject({
  id: z.string().max(100).optional(), // accepted but ignored: ids are assigned by the server
  provider: z.string().max(50),
  modelKey: z.string().max(100),
  monthlyRequests: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  taskType: z.string().max(50),
  quality: z.string().max(50),
  repeatedPrefixPct: z.number(),
  batchEligiblePct: z.number(),
});

const bodySchema = z.strictObject({
  workloads: z
    .array(workloadSchema)
    .min(1, "Add at least one workload.")
    .max(MAX_WORKLOADS, `A report can hold at most ${MAX_WORKLOADS} workloads.`),
});

function fail(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ ok: false, code, message }, { status, headers });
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

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const hits = defaultStore.hit(`reports:ip:${ip}`, Date.now(), REPORT_RATE_LIMIT.windowMs);
  if (hits > REPORT_RATE_LIMIT.max) {
    return fail(429, "rate_limited", "Too many reports saved. Please wait a few minutes and try again.", {
      "Retry-After": String(Math.ceil(REPORT_RATE_LIMIT.windowMs / 1000)),
    });
  }

  const text = await readLimited(request, MAX_BODY_BYTES);
  if (text === null) {
    return fail(413, "too_large", "That request is too large.");
  }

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

  // Same validator as the analyzer form (provider/model/task/quality, ranges, priced models).
  const drafts: WorkloadDraft[] = input.data.workloads.map((w, i) => ({
    id: `w${i + 1}`,
    provider: w.provider as WorkloadDraft["provider"],
    modelKey: w.modelKey,
    monthlyRequests: String(w.monthlyRequests),
    inputTokens: String(w.inputTokens),
    outputTokens: String(w.outputTokens),
    taskType: w.taskType as WorkloadDraft["taskType"],
    quality: w.quality as WorkloadDraft["quality"],
    repeatedPrefixPct: String(w.repeatedPrefixPct),
    batchEligiblePct: String(w.batchEligiblePct),
    origins: {},
  }));
  const validation = validateAll(drafts);
  if (!validation.valid) {
    const [badId, errors] = Object.entries(validation.errorsById)[0] ?? [];
    const message = (errors ? Object.values(errors)[0] : undefined) ?? "Check the workload details.";
    return fail(422, "invalid_workloads", `${badId ? `Workload ${badId.slice(1)}: ` : ""}${message}`);
  }

  let report;
  try {
    report = analyzeWorkloads(validation.workloads);
  } catch (err) {
    if (err instanceof UnpricedModelError) {
      return fail(422, "unpriced_model", "A selected model has no verified price, so it cannot be analysed.");
    }
    console.error("report calculation failed");
    return fail(500, "calculation_failed", "We couldn't calculate this report.");
  }

  try {
    const id = await saveReport(validation.workloads, report);
    return NextResponse.json({ ok: true, id, url: `/r/${id}` }, { status: 201 });
  } catch (err) {
    // Log the error type only: never the request body or database details.
    console.error("report save failed:", err instanceof Error ? err.name : "unknown");
    return fail(503, "storage_unavailable", "We couldn't save your report right now. Please try again shortly.");
  }
}