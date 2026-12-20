import { z } from "zod";
import { PROVIDER_IDS, TIERS } from "@/lib/catalog/index";
import { QUALITY_LEVELS, TASK_TYPES } from "@/lib/workload/types";
import { LIMITS } from "@/lib/workload/validate";

export const MAX_DESCRIPTION_CHARS = 1000;
export const MIN_DESCRIPTION_CHARS = 15;

const source = z.enum(["stated", "inferred", "unknown"]);

/** A field the model reports with its provenance. */
const field = <T extends z.ZodType>(value: T) =>
  z.object({ value: value.nullable(), source });

const count = (max: number) => z.number().int().min(0).max(max);
const percent = z.number().min(0).max(100);

export const intakeWorkloadSchema = z.object({
  label: z.string().max(80).optional(),
  provider: field(z.enum(PROVIDER_IDS)),
  tier: field(z.enum(TIERS)),
  monthlyRequests: field(count(LIMITS.maxRequests)),
  inputTokens: field(count(LIMITS.maxTokens)),
  outputTokens: field(count(LIMITS.maxTokens)),
  taskType: field(z.enum(TASK_TYPES)),
  quality: field(z.enum(QUALITY_LEVELS)),
  repeatedPrefixPct: field(percent),
  batchEligiblePct: field(percent),
});

export const intakeResponseSchema = z.object({
  workloads: z.array(intakeWorkloadSchema).min(1).max(10),
});

export type IntakeWorkload = z.infer<typeof intakeWorkloadSchema>;
export type IntakeResponse = z.infer<typeof intakeResponseSchema>;
