import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeWorkloads } from "@/lib/engine";
import { MAX_BODY_BYTES, REPORT_RATE_LIMIT, isValidReportId } from "@/lib/reports";
import { MAX_WORKLOADS } from "@/lib/workload/ops";

// Neon is mocked: no test needs a real database or DATABASE_URL.
const sqlMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ sql: sqlMock }));

import { POST } from "./route";

const good = {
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

let ipCounter = 0;
/** Each test gets its own IP so the shared in-memory rate limiter never leaks between tests. */
function post(body: unknown, init: { ip?: string; headers?: Record<string, string>; raw?: string } = {}) {
  const ip = init.ip ?? `10.0.0.${++ipCounter}`;
  return POST(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...init.headers },
      body: init.raw ?? JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  sqlMock.mockReset();
  sqlMock.mockResolvedValue([]);
});

describe("POST /api/reports: success", () => {
  it("saves a valid workload and returns its id and share url", async () => {
    const res = await post({ workloads: [good] });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(isValidReportId(data.id)).toBe(true);
    expect(data.url).toBe(`/r/${data.id}`);
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });

  it("recalculates on the server with the existing engine and stores that result", async () => {
    await post({ workloads: [good, { ...good, provider: "openai", modelKey: "openai-flagship", quality: "frontier" }] });
    const [, ...values] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    const stored = JSON.parse(values[4] as string);
    const expected = analyzeWorkloads(JSON.parse(values[3] as string));
    expect(stored.totals.monthlySavings).toBeCloseTo(expected.totals.monthlySavings, 6);
    expect(stored.totals.currentMonthly).toBeCloseTo(expected.totals.currentMonthly, 6);
    expect(stored.lines).toHaveLength(2);
  });

  it("ignores client-supplied workload ids and assigns its own", async () => {
    await post({ workloads: [{ ...good, id: "attacker-chosen" }] });
    const [, ...values] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(JSON.parse(values[3] as string)[0].id).toBe("w1");
  });
});

describe("POST /api/reports: never trusts the browser for results", () => {
  it("rejects a request that tries to supply totals or a finished report", async () => {
    for (const extra of [
      { totals: { monthlySavings: 999999 } },
      { report: { totals: { monthlySavings: 999999 } } },
      { headline_monthly_savings: 999999 },
    ]) {
      const res = await post({ workloads: [good], ...extra });
      expect(res.status).toBe(400);
    }
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("rejects personal fields smuggled into a workload", async () => {
    const res = await post({ workloads: [{ ...good, email: "a@b.co", company: "Acme" }] });
    expect(res.status).toBe(400);
    expect(sqlMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/reports: invalid input", () => {
  it("rejects a body that is not JSON", async () => {
    const res = await post(null, { raw: "{not json" });
    expect(res.status).toBe(400);
    expect((await res.json()).ok).toBe(false);
  });

  it("rejects the wrong shape and wrong types", async () => {
    for (const body of [null, [], {}, { workloads: "x" }, { workloads: [{ ...good, monthlyRequests: "100" }] }, { workloads: [{}] }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("rejects an empty workload list", async () => {
    const res = await post({ workloads: [] });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/at least one/i);
  });

  it("rejects more workloads than the limit", async () => {
    const res = await post({ workloads: Array.from({ length: MAX_WORKLOADS + 1 }, () => good) });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/at most/i);
    // exactly the limit is fine
    expect((await post({ workloads: Array.from({ length: MAX_WORKLOADS }, () => good) })).status).toBe(201);
  });

  it("rejects an unknown model key", async () => {
    const res = await post({ workloads: [{ ...good, modelKey: "does-not-exist" }] });
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/^Workload 1: /);
  });

  it("rejects a model that belongs to a different provider", async () => {
    expect((await post({ workloads: [{ ...good, provider: "openai" }] })).status).toBe(422);
  });

  it("rejects an invalid provider, task type and quality", async () => {
    for (const bad of [{ provider: "nope" }, { taskType: "nope" }, { quality: "nope" }]) {
      expect((await post({ workloads: [{ ...good, ...bad }] })).status).toBe(422);
    }
  });

  it("rejects an unpriced model", async () => {
    const res = await post({ workloads: [{ ...good, provider: "groq", modelKey: "groq-mid" }] });
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/pricing/i);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("rejects out-of-range numbers", async () => {
    for (const bad of [
      { monthlyRequests: 0 },
      { monthlyRequests: -5 },
      { monthlyRequests: 1.5 },
      { inputTokens: 0 },
      { outputTokens: 99_000_000 },
      { repeatedPrefixPct: 101 },
      { batchEligiblePct: -1 },
      { monthlyRequests: 1e21 },
    ]) {
      expect((await post({ workloads: [{ ...good, ...bad }] })).status, JSON.stringify(bad)).toBe(422);
    }
  });

  it("names which workload is wrong", async () => {
    const res = await post({ workloads: [good, { ...good, monthlyRequests: -1 }] });
    expect((await res.json()).message).toMatch(/^Workload 2: /);
  });
});

describe("POST /api/reports: request size", () => {
  it("rejects a body over the limit with 413", async () => {
    const res = await post(null, { raw: JSON.stringify({ workloads: [good], pad: "x".repeat(MAX_BODY_BYTES) }) });
    expect(res.status).toBe(413);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("rejects a declared content-length over the limit before reading", async () => {
    const res = await post({ workloads: [good] }, { headers: { "content-length": String(MAX_BODY_BYTES + 1) } });
    expect(res.status).toBe(413);
  });
});

describe("POST /api/reports: rate limiting", () => {
  it("returns 429 with Retry-After once an IP exceeds the limit, without affecting other IPs", async () => {
    const ip = "203.0.113.50";
    for (let i = 0; i < REPORT_RATE_LIMIT.max; i++) {
      expect((await post({ workloads: [good] }, { ip })).status).toBe(201);
    }
    const blocked = await post({ workloads: [good] }, { ip });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect((await post({ workloads: [good] }, { ip: "203.0.113.51" })).status).toBe(201);
  });
});

describe("POST /api/reports: database failure", () => {
  it("answers 503 with a generic message and leaks no internal detail", async () => {
    sqlMock.mockRejectedValue(new Error("password authentication failed for user neondb_owner at ep-secret-host.neon.tech"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ workloads: [good] });
    expect(res.status).toBe(503);
    const text = JSON.stringify(await res.json());
    expect(text).not.toMatch(/password|neondb_owner|ep-secret|neon\.tech|DATABASE_URL/i);
    expect(JSON.parse(text)).toMatchObject({ ok: false, code: "storage_unavailable" });
    // The log line carries the error type only, never the request or the database message.
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toMatch(/password|ep-secret|anthropic|100000/);
    spy.mockRestore();
  });
});