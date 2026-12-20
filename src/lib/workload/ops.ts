import {
  modelForTier,
  modelsForProvider,
  isPriced,
  type ProviderId,
} from "@/lib/catalog/index";
import type { FieldName, WorkloadDraft } from "./types";

export const MAX_WORKLOADS = 10;

let counter = 0;
export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  counter += 1;
  return `w_${Date.now().toString(36)}_${counter}`;
}

/** Best default model for a provider: its flagship if priced, else first priced. */
export function defaultModelKey(provider: ProviderId): string {
  const flagship = modelForTier(provider, "flagship");
  if (isPriced(flagship)) return flagship!.key;
  return modelsForProvider(provider).find((m) => isPriced(m))?.key ?? "";
}

/**
 * A new, blank manual line. Numeric fields start empty on purpose: we never
 * pre-fill volumes or token counts the user did not give us.
 */
export function createDraft(overrides: Partial<WorkloadDraft> = {}): WorkloadDraft {
  return {
    id: newId(),
    provider: "openai",
    modelKey: defaultModelKey("openai"),
    monthlyRequests: "",
    inputTokens: "",
    outputTokens: "",
    taskType: "chat",
    quality: "good_enough",
    repeatedPrefixPct: "0",
    batchEligiblePct: "0",
    origins: {},
    ...overrides,
  };
}

export function addWorkload(list: WorkloadDraft[]): WorkloadDraft[] {
  if (list.length >= MAX_WORKLOADS) return list;
  return [...list, createDraft()];
}

/** At least one workload always remains. */
export function removeWorkload(list: WorkloadDraft[], id: string): WorkloadDraft[] {
  if (list.length <= 1) return list;
  return list.filter((w) => w.id !== id);
}

/**
 * Update one field. Editing a field clears its AI "inferred/unknown" marker,
 * because the user has now confirmed or replaced that value. Changing the
 * provider re-selects a valid model for that provider.
 */
export function updateField<K extends FieldName>(
  list: WorkloadDraft[],
  id: string,
  field: K,
  value: WorkloadDraft[K],
): WorkloadDraft[] {
  return list.map((w) => {
    if (w.id !== id) return w;
    const origins = { ...w.origins };
    delete origins[field];
    const next: WorkloadDraft = { ...w, [field]: value, origins };
    if (field === "provider") {
      const provider = value as WorkloadDraft["provider"];
      next.modelKey = provider ? defaultModelKey(provider) : "";
      delete next.origins.modelKey;
    }
    return next;
  });
}

/** Append AI-extracted lines, replacing a single untouched blank starter line. */
export function appendExtracted(
  list: WorkloadDraft[],
  extracted: WorkloadDraft[],
): WorkloadDraft[] {
  const isBlank = (w: WorkloadDraft) =>
    w.monthlyRequests === "" && w.inputTokens === "" && w.outputTokens === "";
  const base = list.length === 1 && isBlank(list[0]) ? [] : list;
  return [...base, ...extracted].slice(0, MAX_WORKLOADS);
}
