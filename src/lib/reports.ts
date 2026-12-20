import { z } from "zod";
import { MODELS, isPriced } from "@/lib/catalog";
import type { Report } from "@/lib/engine";
import type { Workload } from "@/lib/workload/types";

/**
 * Server-side repository for public report snapshots (Neon Postgres).
 *
 * Server-only: this module (and `@/lib/db`) must only be imported from route
 * handlers, server components and metadata/image routes, never from a client
 * component. The database module is imported lazily, so merely importing this
 * file (tests, `next build`) never needs DATABASE_URL.
 *
 * Privacy: a snapshot holds ONLY the workload inputs and the calculated
 * report. There is deliberately no email, company, IP address or free text.
 */

/** Bump when the engine's calculations or Report shape change. Stored with each snapshot. */
export const ENGINE_VERSION = "2026-12-20.1";

/** Largest accepted POST body. Ten workloads are about 3 KB. */
export const MAX_BODY_BYTES = 16 * 1024;

/** Save attempts allowed per IP per window. Process-local, see the route's notes. */
export const REPORT_RATE_LIMIT = { max: 10, windowMs: 10 * 60 * 1000 } as const;

/** crypto.randomUUID() output: version 4, 122 random bits, lower-case. */
const REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isValidReportId(id: unknown): id is string {
  return typeof id === "string" && REPORT_ID.test(id);
}

/**
 * The oldest "checked on" date across every priced model: all prices in a
 * snapshot were verified on or after this date. ISO dates sort as text.
 */
export function catalogCheckedOn(): string {
  const dates = MODELS.filter(isPriced)
    .map((m) => m.checkedOn)
    .sort();
  return dates[0] ?? "unknown";
}

/** Copy only the known workload fields, so nothing else can ever be stored or shown. */
export function publicWorkload(w: Workload): Workload {
  return {
    id: w.id,
    provider: w.provider,
    modelKey: w.modelKey,
    monthlyRequests: w.monthlyRequests,
    inputTokens: w.inputTokens,
    outputTokens: w.outputTokens,
    taskType: w.taskType,
    quality: w.quality,
    repeatedPrefixPct: w.repeatedPrefixPct,
    batchEligiblePct: w.batchEligiblePct,
  };
}

export interface StoredReport {
  id: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  engineVersion: string;
  catalogCheckedOn: string;
  workloads: Workload[];
  /** The exact snapshot calculated when the report was saved. */
  report: Report;
  headlineMonthlySavings: number;
}

async function getSql() {
  const { sql } = await import("@/lib/db");
  return sql;
}

/**
 * Insert a snapshot and return its new public ID. Throws if the database is
 * unreachable; callers must turn that into a generic error for the browser.
 */
export async function saveReport(workloads: Workload[], report: Report): Promise<string> {
  const id = crypto.randomUUID();
  const sql = await getSql();
  await sql`
    INSERT INTO reports (
      id, engine_version, catalog_checked_on, workloads, result, headline_monthly_savings
    ) VALUES (
      ${id},
      ${ENGINE_VERSION},
      ${catalogCheckedOn()},
      ${JSON.stringify(workloads.map(publicWorkload))}::jsonb,
      ${JSON.stringify(report)}::jsonb,
      ${report.totals.monthlySavings}
    )
  `;
  return id;
}

const numberish = z.union([z.number(), z.string()]).transform((v) => Number(v));

/** Shape of a row as Neon returns it. Anything unexpected means we do not show it. */
const rowSchema = z.object({
  id: z.string(),
  created_at: z.union([z.date(), z.string()]),
  engine_version: z.string(),
  catalog_checked_on: z.string(),
  workloads: z.array(z.record(z.string(), z.unknown())).min(1),
  result: z
    .object({
      lines: z.array(z.unknown()).min(1),
      totals: z
        .object({
          currentMonthly: z.number(),
          optimizedMonthly: z.number(),
          monthlySavings: z.number(),
          annualSavings: z.number(),
        })
        .loose(),
    })
    .loose(),
  headline_monthly_savings: numberish,
});

/**
 * Look a report up by ID. Returns null for an unknown or malformed ID, and for
 * a stored row that no longer has the expected shape. Throws on database failure.
 */
export async function getReport(id: string): Promise<StoredReport | null> {
  if (!isValidReportId(id)) return null;

  const sql = await getSql();
  const rows = await sql`
    SELECT id, created_at, engine_version, catalog_checked_on, workloads, result,
           headline_monthly_savings
    FROM reports
    WHERE id = ${id}
    LIMIT 1
  `;
  if (rows.length === 0) return null;

  const parsed = rowSchema.safeParse(rows[0]);
  if (!parsed.success) return null;
  const row = parsed.data;
  if (row.workloads.length !== row.result.lines.length) return null;

  return {
    id: row.id,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    engineVersion: row.engine_version,
    catalogCheckedOn: row.catalog_checked_on,
    workloads: row.workloads.map((w) => publicWorkload(w as unknown as Workload)),
    report: row.result as unknown as Report,
    headlineMonthlySavings: row.headline_monthly_savings,
  };
}