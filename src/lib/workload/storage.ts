import { z } from "zod";
import { PROVIDER_IDS, getModel } from "@/lib/catalog/index";
import { defaultModelKey } from "./ops";
import {
  FIELD_NAMES,
  QUALITY_LEVELS,
  TASK_TYPES,
  type WorkloadDraft,
} from "./types";

export const STORAGE_KEY = "tokenwise.analyzer";
export const STORAGE_VERSION = 1;

/** The subset of the Storage API we use, so tests can pass an in-memory fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const draftSchema = z.object({
  id: z.string().min(1),
  provider: z.enum([...PROVIDER_IDS, ""]),
  modelKey: z.string(),
  monthlyRequests: z.string(),
  inputTokens: z.string(),
  outputTokens: z.string(),
  taskType: z.enum([...TASK_TYPES, ""]),
  quality: z.enum([...QUALITY_LEVELS, ""]),
  repeatedPrefixPct: z.string(),
  batchEligiblePct: z.string(),
  origins: z.partialRecord(z.enum(FIELD_NAMES), z.enum(["inferred", "unknown"])),
});

const payloadSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  workloads: z.array(draftSchema).min(1).max(50),
  description: z.string().max(5000).default(""),
});

export interface SavedState {
  workloads: WorkloadDraft[];
  description: string;
}

/** Repair stale model keys (e.g. a model removed from the catalogue). */
function repair(draft: WorkloadDraft): WorkloadDraft {
  if (!draft.provider) return draft;
  const model = getModel(draft.modelKey);
  if (model && model.provider === draft.provider) return draft;
  return { ...draft, modelKey: defaultModelKey(draft.provider) };
}

/**
 * Load saved state. Returns null for missing, corrupt, outdated or unreadable
 * data and clears bad entries, so the app falls back to a fresh form instead
 * of crashing.
 */
export function loadState(store: KeyValueStore | null): SavedState | null {
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = payloadSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      store.removeItem(STORAGE_KEY);
      return null;
    }
    return {
      workloads: parsed.data.workloads.map(repair),
      description: parsed.data.description,
    };
  } catch {
    try {
      store.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    return null;
  }
}

/** Save state. Never throws (private mode / quota errors are non-fatal). */
export function saveState(store: KeyValueStore | null, state: SavedState): boolean {
  if (!store) return false;
  try {
    store.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, ...state }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearState(store: KeyValueStore | null): void {
  try {
    store?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Safe accessor: window.localStorage can throw in sandboxed or private contexts. */
export function getBrowserStore(): KeyValueStore | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}
