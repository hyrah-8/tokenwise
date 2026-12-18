import { z } from "zod";
import { draftSchema } from "@/lib/workload/storage";
import type { WorkloadDraft } from "@/lib/workload/types";

const okSchema = z.object({
  ok: z.literal(true),
  workloads: z.array(draftSchema).min(1).max(10),
  labels: z.array(z.string()).optional(),
});
const errSchema = z.object({ ok: z.literal(false), message: z.string() });

export type ExtractResult =
  | { ok: true; workloads: WorkloadDraft[]; labels: string[] }
  | { ok: false; message: string };

const GENERIC =
  "Something went wrong with AI intake. Your form is unchanged, so you can fill it in manually.";

/** Interpret the server's JSON. Pure, so the fallback behaviour is testable. */
export function interpretResponse(status: number, json: unknown): ExtractResult {
  const ok = okSchema.safeParse(json);
  if (status >= 200 && status < 300 && ok.success) {
    return { ok: true, workloads: ok.data.workloads, labels: ok.data.labels ?? [] };
  }
  const err = errSchema.safeParse(json);
  return { ok: false, message: err.success ? err.data.message : GENERIC };
}

/** Call the server route. Never throws; failures become a friendly message. */
export async function extractWorkloads(
  description: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ExtractResult> {
  try {
    const res = await fetchImpl("/api/intake", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ description }),
      signal: AbortSignal.timeout(20_000),
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      /* non-JSON body */
    }
    return interpretResponse(res.status, json);
  } catch {
    return { ok: false, message: GENERIC };
  }
}
