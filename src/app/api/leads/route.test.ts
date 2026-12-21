import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeWorkloads, formatMoney } from "@/lib/engine";
import { LEAD_RATE_LIMIT, MAX_LEAD_BODY_BYTES } from "@/lib/leads";
import { getReport, publicWorkload } from "@/lib/reports";
import type { Workload } from "@/lib/workload/types";

// Neon and Resend are mocked: no test needs a database, an API key or the network.
const sqlMock = vi.hoisted(() => vi.fn());
const sendMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ sql: sqlMock }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

import { POST } from "./route";

const workload: Workload = {
  id: "w1",
  provider: "anthropic",
  modelKey: "anthropic-flagship",
  monthlyRequests: 100_000,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "chat",
  quality: "good_enough",
  repeatedPrefixPct: 60,
  batchEligiblePct: 0,
};

type Lead = {
  id: string;
  report_id: string;
  email: string;
  company: string | null;
  role: string | null;
  band: string;
  email_status: string;
};

// A tiny in-memory stand-in for the two tables, keyed off the SQL text.
const db = vi.hoisted(() => ({
  reports: new Map<string, Record<string, unknown>>(),
  leads: [] as Array<{
    id: string;
    report_id: string;
    email: string;
    company: string | null;
    role: string | null;
    band: string;
    email_status: string;
  }>,
  queries: [] as string[],
  failLeadInsert: false,
  nextId: 1,
}));

function installFakeDb() {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray, ...v: unknown[]) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    db.queries.push(q);
    if (q.startsWith("SELECT id, created_at")) {
      const row = db.reports.get(v[0] as string);
      return row ? [row] : [];
    }
    if (q.startsWith("INSERT INTO leads")) {
      if (db.failLeadInsert) throw new Error("password authentication failed for neondb_owner at ep-secret.neon.tech");
      const [report_id, email, company, role, band] = v as [string, string, string | null, string | null, string];
      const existing = db.leads.find((l) => l.report_id === report_id && l.email.toLowerCase() === email.toLowerCase());
      if (existing) {
        existing.company = company ?? existing.company;
        existing.role = role ?? existing.role;
        existing.band = band;
        return [{ id: existing.id, email_status: existing.email_status }];
      }
      const lead: Lead = {
        id: `00000000-0000-4000-8000-${String(db.nextId++).padStart(12, "0")}`,
        report_id,
        email,
        company,
        role,
        band,
        email_status: "pending",
      };
      db.leads.push(lead);
      return [{ id: lead.id, email_status: lead.email_status }];
    }
    if (q.includes("SET email_status = 'sending'")) {
      const lead = db.leads.find((l) => l.id === v[0]);
      if (lead && (lead.email_status === "pending" || lead.email_status === "failed")) {
        lead.email_status = "sending";
        return [{ id: lead.id }];
      }
      return [];
    }
    if (q.startsWith("UPDATE leads SET email_status =")) {
      const lead = db.leads.find((l) => l.id === v[1]);
      if (lead) lead.email_status = v[0] as string;
      return [];
    }
    throw new Error(`unexpected query: ${q}`);
  });
}

function seedReport(): string {
  const id = crypto.randomUUID();
  const report = analyzeWorkloads([workload]);
  db.reports.set(id, {
    id,
    created_at: new Date().toISOString(),
    engine_version: "test",
    catalog_checked_on: "2026-12-19",
    workloads: [publicWorkload(workload)],
    result: report,
    headline_monthly_savings: report.totals.monthlySavings,
  });
  return id;
}

let ipCounter = 0;
function post(body: unknown, init: { ip?: string; headers?: Record<string, string>; raw?: string } = {}) {
  const ip = init.ip ?? `10.1.0.${++ipCounter}`;
  return POST(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...init.headers },
      body: init.raw ?? JSON.stringify(body),
    }),
  );
}

let reportId: string;
const valid = () => ({ reportId, email: "Ada@Example.com", monthlySpendBand: "1k_10k" });

beforeEach(() => {
  db.reports.clear();
  db.leads.length = 0;
  db.queries.length = 0;
  db.failLeadInsert = false;
  db.nextId = 1;
  sqlMock.mockReset();
  installFakeDb();
  sendMock.mockReset();
  sendMock.mockResolvedValue({ data: { id: "email_1" }, error: null });
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("RESEND_FROM_EMAIL", "onboarding@resend.dev");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://tokenwise.example");
  reportId = seedReport();
});

describe("POST /api/leads: success", () => {
  it("stores the lead, emails the report link, and marks it sent", async () => {
    const res = await post({ ...valid(), company: "Acme", role: "CTO" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "sent" });

    expect(db.leads).toHaveLength(1);
    expect(db.leads[0]).toMatchObject({
      report_id: reportId,
      email: "ada@example.com", // normalised
      company: "Acme",
      role: "CTO",
      band: "1k_10k",
      email_status: "sent",
    });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const mail = sendMock.mock.calls[0][0];
    expect(mail.to).toBe("ada@example.com");
    expect(mail.from).toBe("onboarding@resend.dev");
    expect(mail.html).toContain(`https://tokenwise.example/r/${reportId}`);
    expect(mail.text).toContain(`https://tokenwise.example/r/${reportId}`);
  });

  it("uses the stored report's numbers in the email", async () => {
    await post(valid());
    const stored = await getReport(reportId);
    const mail = sendMock.mock.calls[0][0];
    expect(mail.text).toContain(formatMoney(stored!.report.totals.monthlySavings));
    expect(mail.text).toContain(formatMoney(stored!.report.totals.annualSavings));
  });

  it("makes company and role optional", async () => {
    expect((await post(valid())).status).toBe(200);
    expect(db.leads[0].company).toBeNull();
    expect(db.leads[0].role).toBeNull();
  });
});

describe("POST /api/leads: invalid input", () => {
  it("rejects an invalid email", async () => {
    for (const email of ["", "nope", "a@b", "a b@c.com", "x".repeat(260) + "@example.com"]) {
      const res = await post({ ...valid(), email });
      expect(res.status, email).toBe(400);
      expect((await res.json()).message).toMatch(/email/i);
    }
    expect(db.leads).toHaveLength(0);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid report id without touching the database", async () => {
    for (const bad of ["", "abc", "1", "../etc/passwd", "00000000-0000-0000-0000-000000000000"]) {
      expect((await post({ ...valid(), reportId: bad })).status, bad).toBe(400);
    }
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("answers 404 for a well-formed id that is not a saved report", async () => {
    const res = await post({ ...valid(), reportId: crypto.randomUUID() });
    expect(res.status).toBe(404);
    expect(db.leads).toHaveLength(0);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("rejects a spend band that is not on the allowlist, or missing", async () => {
    for (const monthlySpendBand of ["huge", "", "1k_10k; DROP TABLE leads", undefined]) {
      expect((await post({ ...valid(), monthlySpendBand })).status, String(monthlySpendBand)).toBe(400);
    }
    expect(db.leads).toHaveLength(0);
  });

  it("rejects over-long and control-character fields", async () => {
    expect((await post({ ...valid(), company: "x".repeat(101) })).status).toBe(400);
    expect((await post({ ...valid(), role: "y".repeat(101) })).status).toBe(400);
    expect((await post({ ...valid(), company: "Acme\r\nBcc: evil@x.com" })).status).toBe(400);
  });

  it("rejects browser-supplied totals and other unknown fields", async () => {
    for (const extra of [{ totals: { monthlySavings: 999999 } }, { report: {} }, { monthlySavings: 1 }]) {
      expect((await post({ ...valid(), ...extra })).status).toBe(400);
    }
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("rejects a body that is not JSON", async () => {
    expect((await post(null, { raw: "{nope" })).status).toBe(400);
  });
});

describe("POST /api/leads: request size and rate limit", () => {
  it("rejects an oversized body with 413", async () => {
    const res = await post(null, { raw: JSON.stringify({ ...valid(), company: "x".repeat(MAX_LEAD_BODY_BYTES) }) });
    expect(res.status).toBe(413);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("rejects a declared content-length over the limit", async () => {
    const res = await post(valid(), { headers: { "content-length": String(MAX_LEAD_BODY_BYTES + 1) } });
    expect(res.status).toBe(413);
  });

  it("returns 429 with Retry-After after too many requests from one IP", async () => {
    const ip = "203.0.113.77";
    for (let i = 0; i < LEAD_RATE_LIMIT.max; i++) {
      expect((await post({ ...valid(), email: `user${i}@example.com` }, { ip })).status).toBe(200);
    }
    const blocked = await post({ ...valid(), email: "late@example.com" }, { ip });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect((await post(valid(), { ip: "203.0.113.78" })).status).toBe(200);
  });
});

describe("POST /api/leads: duplicates", () => {
  it("does not create a second lead or send a second email for the same report and email", async () => {
    expect((await post(valid())).status).toBe(200);
    const again = await post({ ...valid(), email: "ADA@example.com", company: "Acme" });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true, status: "already_sent" });
    expect(db.leads).toHaveLength(1);
    expect(db.leads[0].company).toBe("Acme"); // details are updated
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it("does not send twice when a send is already in progress", async () => {
    await post(valid());
    db.leads[0].email_status = "sending";
    const res = await post(valid());
    expect(await res.json()).toEqual({ ok: true, status: "in_progress" });
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it("allows the same email on a different report", async () => {
    await post(valid());
    const other = seedReport();
    expect((await post({ ...valid(), reportId: other })).status).toBe(200);
    expect(db.leads).toHaveLength(2);
    expect(sendMock).toHaveBeenCalledTimes(2);
  });
});

describe("POST /api/leads: honeypot", () => {
  it("pretends to succeed but stores and sends nothing", async () => {
    const res = await post({ ...valid(), website: "http://spam.example" });
    expect(res.status).toBe(200);
    expect(db.leads).toHaveLength(0);
    expect(sendMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/leads: database failure", () => {
  it("answers 503 with a generic message, sends nothing, and leaks no detail", async () => {
    db.failLeadInsert = true;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(valid());
    expect(res.status).toBe(503);
    const text = JSON.stringify(await res.json());
    expect(text).not.toMatch(/password|neondb_owner|ep-secret|neon\.tech|DATABASE_URL/i);
    expect(JSON.parse(text)).toMatchObject({ ok: false, code: "storage_unavailable" });
    expect(sendMock).not.toHaveBeenCalled();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toMatch(/password|ep-secret|ada@example|neondb_owner/);
    spy.mockRestore();
  });
});

describe("POST /api/leads: email delivery", () => {
  it("keeps the lead, marks it failed and answers 502 when Resend rejects the email", async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: "validation_error", message: "only ada@example.com may receive" } });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(valid());
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, code: "email_failed" });
    expect(JSON.stringify(body)).not.toMatch(/re_test_key|ada@example/);
    expect(db.leads).toHaveLength(1);
    expect(db.leads[0].email_status).toBe("failed");
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/ada@example|re_test_key/);
    spy.mockRestore();
  });

  it("marks the lead failed when Resend throws", async () => {
    sendMock.mockRejectedValue(new Error("network down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post(valid())).status).toBe(502);
    expect(db.leads[0].email_status).toBe("failed");
    spy.mockRestore();
  });

  it("fails safely, without calling Resend, when email is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post(valid())).status).toBe(502);
    expect(sendMock).not.toHaveBeenCalled();
    expect(db.leads[0].email_status).toBe("failed");
    spy.mockRestore();
  });

  it("retries after a failed delivery on the same lead, then sends exactly once", async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { name: "rate_limit_exceeded", message: "slow down" } });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post(valid())).status).toBe(502);
    expect(db.leads[0].email_status).toBe("failed");

    const retry = await post(valid());
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ ok: true, status: "sent" });
    expect(db.leads).toHaveLength(1); // same lead, not a duplicate
    expect(db.leads[0].email_status).toBe("sent");
    expect(sendMock).toHaveBeenCalledTimes(2);

    await post(valid()); // a third submit must not send again
    expect(sendMock).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});

describe("privacy: public reports never contain lead details", () => {
  it("keeps email, company and role out of the report snapshot and its queries", async () => {
    await post({ ...valid(), company: "Acme Secret Co", role: "CTO" });
    db.queries.length = 0;

    const stored = await getReport(reportId);
    expect(stored).not.toBeNull();
    const json = JSON.stringify(stored);
    expect(json).not.toMatch(/ada@example|Acme Secret|"role"|"email"|"company"/i);

    // The public lookup only reads `reports`, never `leads`.
    expect(db.queries.length).toBeGreaterThan(0);
    for (const q of db.queries) expect(q.toLowerCase()).not.toContain("leads");
  });

  it("never writes personal details into the reports table", async () => {
    await post({ ...valid(), company: "Acme Secret Co" });
    for (const q of db.queries) {
      if (/^(INSERT|UPDATE)/.test(q)) expect(q).toMatch(/\bleads\b/);
    }
    expect(JSON.stringify(db.reports.get(reportId))).not.toMatch(/ada@example|Acme Secret/);
  });
});
