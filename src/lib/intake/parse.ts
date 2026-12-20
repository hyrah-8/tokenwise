import { modelForTier, isPriced, type Tier } from "@/lib/catalog/index";
import { defaultModelKey, newId } from "@/lib/workload/ops";
import type {
  FieldName,
  FieldOrigins,
  WorkloadDraft,
} from "@/lib/workload/types";
import { intakeResponseSchema, type IntakeWorkload } from "./schema";

export type IntakeFailure = "invalid_json" | "invalid_shape" | "empty";

export type ParseResult =
  | { ok: true; workloads: WorkloadDraft[]; labels: string[] }
  | { ok: false; reason: IntakeFailure; message: string };

export const FAILURE_MESSAGE: Record<IntakeFailure, string> = {
  invalid_json:
    "The AI returned something we could not read. Your manual form is unchanged, so you can fill it in directly.",
  invalid_shape:
    "The AI's answer did not match the expected format, so we discarded it. Your manual form is unchanged.",
  empty:
    "The AI did not find any workloads in that description. Try adding request volumes, or use the form below.",
};

/** Pull a JSON object out of model text, tolerating code fences or chatter. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no json object");
  return JSON.parse(trimmed.slice(start, end + 1));
}

/**
 * Map one validated AI workload onto a form draft, recording provenance.
 * Rule: a value the AI did not state is never invented. Unknown numbers stay
 * blank for the user; unknown percentages default to a conservative 0 and are
 * flagged so the user reviews them.
 */
export function toDraft(item: IntakeWorkload): WorkloadDraft {
  const origins: FieldOrigins = {};
  const mark = (name: FieldName, src: "stated" | "inferred" | "unknown", empty: boolean) => {
    if (empty || src === "unknown") origins[name] = "unknown";
    else if (src === "inferred") origins[name] = "inferred";
  };

  const num = (name: FieldName, f: { value: number | null; source: IntakeWorkload["monthlyRequests"]["source"] }, fallback = "") => {
    mark(name, f.source, f.value === null);
    return f.value === null ? fallback : String(f.value);
  };

  const provider = item.provider.value;
  mark("provider", item.provider.source, provider === null);

  const tier: Tier | null = item.tier.value;
  mark("modelKey", item.tier.source, tier === null || provider === null);

  let modelKey = "";
  if (provider) {
    const candidate = tier ? modelForTier(provider, tier) : undefined;
    // Fall back to a priced model if the requested tier is not offered/priced.
    modelKey = isPriced(candidate) ? candidate!.key : defaultModelKey(provider);
    if (tier && !isPriced(candidate)) origins.modelKey = "inferred";
  }

  mark("taskType", item.taskType.source, item.taskType.value === null);
  mark("quality", item.quality.source, item.quality.value === null);

  return {
    id: newId(),
    provider: provider ?? "",
    modelKey,
    monthlyRequests: num("monthlyRequests", item.monthlyRequests),
    inputTokens: num("inputTokens", item.inputTokens),
    outputTokens: num("outputTokens", item.outputTokens),
    taskType: item.taskType.value ?? "",
    quality: item.quality.value ?? "",
    repeatedPrefixPct: num("repeatedPrefixPct", item.repeatedPrefixPct, "0"),
    batchEligiblePct: num("batchEligiblePct", item.batchEligiblePct, "0"),
    origins,
  };
}

/** Parse + validate raw model text. Never throws. */
export function parseIntakeText(text: string): ParseResult {
  let json: unknown;
  try {
    json = extractJson(text);
  } catch {
    return { ok: false, reason: "invalid_json", message: FAILURE_MESSAGE.invalid_json };
  }
  const parsed = intakeResponseSchema.safeParse(json);
  if (!parsed.success) {
    const empty = Array.isArray((json as { workloads?: unknown })?.workloads) &&
      (json as { workloads: unknown[] }).workloads.length === 0;
    const reason: IntakeFailure = empty ? "empty" : "invalid_shape";
    return { ok: false, reason, message: FAILURE_MESSAGE[reason] };
  }
  return {
    ok: true,
    workloads: parsed.data.workloads.map(toDraft),
    labels: parsed.data.workloads.map((w) => w.label ?? ""),
  };
}
