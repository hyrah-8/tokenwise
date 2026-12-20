import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeWorkloads } from "@/lib/engine";
import type { Workload } from "@/lib/workload/types";

// Neon is mocked: no test needs a real database or DATABASE_URL.
const sqlMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ sql: sqlMock }));

import {
  ENGINE_VERSION,
  catalogCheckedOn,
  getReport,
  isValidReportId,
  publicWorkload,
  saveReport,
} from "./reports";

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
const report = analyzeWorkloads([workload]);
const ID = "3f2b8c1e-5a47-4d0e-9b6a-1c2d3e4f5a6b";

/** A row exactly as Neon returns it: jsonb already parsed, numeric as a string. */
const row = (over: Record<string, unknown> = {}) => ({
  id: ID,
  created_at: new Date("2026-12-20T10:00:00Z"),
  engine_version: ENGINE_VERSION,
  catalog_checked_on: "2026-12-18",
  workloads: [workload],
  result: JSON.parse(JSON.stringify(report)),
  headline_monthly_savings: String(report.totals.monthlySavings),
  ...over,
});

beforeEach(() => {
  sqlMock.mockReset();
});

describe("report IDs", () => {
  it("accepts a v4 UUID and rejects anything else", () => {
    expect(isValidReportId(ID)).toBe(true);
    expect(isValidReportId(crypto.randomUUID())).toBe(true);
    for (const bad of ["", "abc", "1", `${ID}x`, ID.toUpperCase(), "../../etc/passwd", "' OR 1=1 --", null, 5]) {
      expect(isValidReportId(bad)).toBe(false);
    }
  });
});

describe("saveReport", () => {
  it("inserts one parameterised row with a fresh unique id, the engine version and the catalogue date", async () => {
    sqlMock.mockResolvedValue([]);
    const a = await saveReport([workload], report);
    const b = await saveReport([workload], report);

    expect(a).not.toBe(b);
    expect(isValidReportId(a)).toBe(true);
    expect(sqlMock).toHaveBeenCalledTimes(2);

    const [strings, ...values] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(strings.join("?")).toMatch(/INSERT INTO reports/);
    // Values are bound parameters, never spliced into the SQL text.
    expect(strings.join("")).not.toContain(a);
    expect(values[0]).toBe(a);
    expect(values[1]).toBe(ENGINE_VERSION);
    expect(values[2]).toBe(catalogCheckedOn());
    expect(JSON.parse(values[3] as string)).toEqual([workload]);
    expect(JSON.parse(values[4] as string).totals.monthlySavings).toBeCloseTo(report.totals.monthlySavings, 9);
    expect(values[5]).toBeCloseTo(report.totals.monthlySavings, 9);
  });

  it("rejects (so callers can answer safely) when the database fails", async () => {
    sqlMock.mockRejectedValue(new Error("connection to ep-secret-host refused"));
    await expect(saveReport([workload], report)).rejects.toThrow();
  });

  it("catalogue date is an ISO date", () => {
    expect(catalogCheckedOn()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("getReport", () => {
  it("returns the saved snapshot, exactly as stored", async () => {
    sqlMock.mockResolvedValue([row()]);
    const got = await getReport(ID);
    expect(got).not.toBeNull();
    expect(got!.id).toBe(ID);
    expect(got!.createdAt).toBe("2026-12-20T10:00:00.000Z");
    expect(got!.engineVersion).toBe(ENGINE_VERSION);
    expect(got!.catalogCheckedOn).toBe("2026-12-18");
    expect(got!.workloads).toEqual([workload]);
    expect(got!.report.totals.monthlySavings).toBeCloseTo(report.totals.monthlySavings, 9);
    expect(got!.headlineMonthlySavings).toBeCloseTo(report.totals.monthlySavings, 9);
  });

  it("looks up with a bound id parameter", async () => {
    sqlMock.mockResolvedValue([row()]);
    await getReport(ID);
    const [strings, ...values] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(strings.join("?")).toMatch(/WHERE id = \?/);
    expect(values).toEqual([ID]);
  });

  it("returns null for an unknown id", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await getReport(ID)).toBeNull();
  });

  it("returns null for a malformed id without touching the database", async () => {
    expect(await getReport("not-a-uuid")).toBeNull();
    expect(await getReport("'; DROP TABLE reports; --")).toBeNull();
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("returns null for a stored row that no longer has the expected shape", async () => {
    sqlMock.mockResolvedValue([row({ result: { nope: true } })]);
    expect(await getReport(ID)).toBeNull();
    sqlMock.mockResolvedValue([row({ workloads: [] })]);
    expect(await getReport(ID)).toBeNull();
    sqlMock.mockResolvedValue([row({ workloads: [workload, workload] })]); // lines/workloads mismatch
    expect(await getReport(ID)).toBeNull();
  });

  it("accepts a string timestamp", async () => {
    sqlMock.mockResolvedValue([row({ created_at: "2026-12-20T10:00:00Z" })]);
    expect((await getReport(ID))!.createdAt).toBe("2026-12-20T10:00:00.000Z");
  });

  it("lets a database failure surface, so the page can show an error instead of a false 404", async () => {
    sqlMock.mockRejectedValue(new Error("boom"));
    await expect(getReport(ID)).rejects.toThrow();
  });
});

describe("public report data contains no personal information", () => {
  const PRIVATE_KEYS = /email|company|^role$|spend_?band|^ip$|ipaddress|phone|^(first|last|user|full)_?name$/i;

  it("stores and returns only the whitelisted workload fields, even if extra data is attached", () => {
    const polluted = { ...workload, email: "a@b.co", company: "Acme", ip: "1.2.3.4" } as unknown as Workload;
    expect(Object.keys(publicWorkload(polluted)).sort()).toEqual(
      [
        "batchEligiblePct",
        "id",
        "inputTokens",
        "modelKey",
        "monthlyRequests",
        "outputTokens",
        "provider",
        "quality",
        "repeatedPrefixPct",
        "taskType",
      ].sort(),
    );
  });

  it("never writes personal fields to the database", async () => {
    sqlMock.mockResolvedValue([]);
    const polluted = { ...workload, email: "a@b.co", company: "Acme", ip: "1.2.3.4" } as unknown as Workload;
    await saveReport([polluted], report);
    const [, ...values] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    const saved = values.map(String).join(" ");
    for (const secret of ["a@b.co", "Acme", "1.2.3.4"]) expect(saved).not.toContain(secret);
  });

  it("the report snapshot itself has no personal-data keys", () => {
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          keys.add(k);
          walk(x);
        }
      }
    };
    walk(report);
    walk([workload]);
    expect([...keys].filter((k) => PRIVATE_KEYS.test(k))).toEqual([]);
  });

  it("a stored row carrying extra personal fields is returned without them", async () => {
    sqlMock.mockResolvedValue([row({ workloads: [{ ...workload, email: "leak@x.io", company: "LeakCo" }] })]);
    const got = await getReport(ID);
    expect(JSON.stringify(got!.workloads)).not.toMatch(/leak@x\.io|LeakCo/);
  });
});