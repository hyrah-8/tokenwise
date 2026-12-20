import type { ProviderId } from "@/lib/catalog/index";

export const TASK_TYPES = [
  "chat",
  "classification",
  "summarisation",
  "code",
  "rag",
  "agentic",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_LABEL: Record<TaskType, string> = {
  chat: "Chat",
  classification: "Classification / Extraction",
  summarisation: "Summarisation",
  code: "Code generation",
  rag: "RAG / Q&A",
  agentic: "Agentic / Multi-step",
};

export const QUALITY_LEVELS = ["frontier", "good_enough", "cheapest"] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export const QUALITY_LABEL: Record<QualityLevel, string> = {
  frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

export const FIELD_NAMES = [
  "provider",
  "modelKey",
  "monthlyRequests",
  "inputTokens",
  "outputTokens",
  "taskType",
  "quality",
  "repeatedPrefixPct",
  "batchEligiblePct",
] as const;
export type FieldName = (typeof FIELD_NAMES)[number];

/**
 * Where a field's value came from when the AI intake filled it.
 *  - "inferred": the model estimated it; the user must review it.
 *  - "unknown":  the description did not say; left blank for the user.
 * A field with no entry was typed by the user or stated in the description.
 */
export type FieldOrigin = "inferred" | "unknown";
export type FieldOrigins = Partial<Record<FieldName, FieldOrigin>>;

/**
 * The editable form state. Numbers are strings so that an empty or half-typed
 * input is representable. `validateDraft` turns a draft into a `Workload`.
 */
export interface WorkloadDraft {
  id: string;
  provider: ProviderId | "";
  /** Catalogue model key, e.g. "openai-flagship". */
  modelKey: string;
  monthlyRequests: string;
  inputTokens: string;
  outputTokens: string;
  taskType: TaskType | "";
  quality: QualityLevel | "";
  repeatedPrefixPct: string;
  batchEligiblePct: string;
  origins: FieldOrigins;
}

/**
 * A fully validated workload line. This is the contract the deterministic cost
 * engine will consume, so it carries no UI concerns.
 */
export interface Workload {
  id: string;
  provider: ProviderId;
  modelKey: string;
  monthlyRequests: number;
  inputTokens: number;
  outputTokens: number;
  taskType: TaskType;
  quality: QualityLevel;
  /** 0-100: share of input tokens that is an identical repeated prefix. */
  repeatedPrefixPct: number;
  /** 0-100: share of requests that can wait up to 24 hours. */
  batchEligiblePct: number;
}

export type FieldErrors = Partial<Record<FieldName, string>>;

export type ValidationResult =
  | { ok: true; workload: Workload }
  | { ok: false; errors: FieldErrors };
