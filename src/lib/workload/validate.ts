import { z } from "zod";
import { PROVIDER_IDS, getModel, isPriced } from "@/lib/catalog/index";
import {
  QUALITY_LEVELS,
  TASK_TYPES,
  type FieldErrors,
  type FieldName,
  type ValidationResult,
  type WorkloadDraft,
} from "./types";

export const LIMITS = {
  maxRequests: 10_000_000_000,
  maxTokens: 2_000_000,
} as const;

const REQUIRED = "This field is required.";

/** Returns undefined for blank input; NaN-safe so junk text fails validation. */
function toNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  return Number(trimmed);
}

const numberField = (label: string, min: number, max: number, integer: boolean) => {
  let schema = z
    .number({ error: `${label} must be a number.` })
    .finite(`${label} must be a number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} must be at most ${max.toLocaleString("en-US")}.`);
  if (integer) schema = schema.int(`${label} must be a whole number.`);
  return schema;
};

const percentField = (label: string) =>
  z
    .number({ error: `${label} must be a number between 0 and 100.` })
    .finite(`${label} must be a number between 0 and 100.`)
    .min(0, `${label} cannot be negative.`)
    .max(100, `${label} cannot be more than 100%.`);

const workloadSchema = z.object({
  provider: z.enum(PROVIDER_IDS, { error: "Choose a provider." }),
  modelKey: z.string().min(1, "Choose a model."),
  monthlyRequests: numberField("Monthly requests", 1, LIMITS.maxRequests, true),
  inputTokens: numberField("Input tokens", 1, LIMITS.maxTokens, true),
  outputTokens: numberField("Output tokens", 1, LIMITS.maxTokens, true),
  taskType: z.enum(TASK_TYPES, { error: "Choose a task type." }),
  quality: z.enum(QUALITY_LEVELS, { error: "Choose a quality requirement." }),
  repeatedPrefixPct: percentField("Repeated prefix"),
  batchEligiblePct: percentField("Batch-eligible share"),
});

const NUMERIC_FIELDS: FieldName[] = [
  "monthlyRequests",
  "inputTokens",
  "outputTokens",
  "repeatedPrefixPct",
  "batchEligiblePct",
];

/** Validate one draft. Pure: no UI, storage or network. */
export function validateDraft(draft: WorkloadDraft): ValidationResult {
  const errors: FieldErrors = {};

  const candidate: Record<string, unknown> = {
    provider: draft.provider,
    modelKey: draft.modelKey,
    taskType: draft.taskType,
    quality: draft.quality,
  };
  for (const field of NUMERIC_FIELDS) {
    const raw = draft[field as keyof WorkloadDraft] as string;
    const value = toNumber(raw);
    if (value === undefined) errors[field] = REQUIRED;
    else candidate[field] = value;
  }

  const parsed = workloadSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as FieldName | undefined;
      if (field && !errors[field]) errors[field] = issue.message;
    }
  }

  // Cross-field rule: model must exist, belong to the provider, and be priced.
  if (!errors.provider && !errors.modelKey) {
    const model = getModel(draft.modelKey);
    if (!model || model.provider !== draft.provider) {
      errors.modelKey = "Choose a model that belongs to this provider.";
    } else if (!isPriced(model)) {
      errors.modelKey =
        "Official pricing for this model is unavailable, so it cannot be analysed. Choose another model.";
    }
  }

  if (Object.keys(errors).length > 0 || !parsed.success) {
    return { ok: false, errors };
  }

  return { ok: true, workload: { id: draft.id, ...parsed.data } };
}

export interface ListValidation {
  valid: boolean;
  /** Errors keyed by workload id. */
  errorsById: Record<string, FieldErrors>;
  /** Present only when every line is valid. */
  workloads: import("./types").Workload[];
}

export function validateAll(drafts: WorkloadDraft[]): ListValidation {
  const errorsById: Record<string, FieldErrors> = {};
  const workloads: import("./types").Workload[] = [];
  for (const draft of drafts) {
    const result = validateDraft(draft);
    if (result.ok) workloads.push(result.workload);
    else errorsById[draft.id] = result.errors;
  }
  const valid = drafts.length > 0 && Object.keys(errorsById).length === 0;
  return { valid, errorsById, workloads: valid ? workloads : [] };
}
