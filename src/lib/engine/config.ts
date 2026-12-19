import type { Tier } from "@/lib/catalog";
import type { QualityLevel, TaskType } from "@/lib/workload/types";
import type { EngineOptions } from "./types";

/**
 * Every assumption the engine makes lives here, in one place, so it can be
 * reviewed, changed and shown to the user. Nothing in analyze.ts hides a number.
 */
export const DEFAULT_OPTIONS: EngineOptions = {
  scope: "same_provider",
  routingEasyShare: 0.6,
  cacheHitRate: 0.9,
  committedDiscount: 0.2,
};

export const TIER_RANK: Record<Tier, number> = { small: 0, mid: 1, flagship: 2 };

/**
 * Lowest tier we consider suitable for each quality requirement and task type.
 * This is a judgement call, not a benchmark result: "frontier" must stay on a
 * flagship; "good enough" accepts a mid-tier model (a smallest model for
 * simple classification); "cheapest that works" accepts the smallest model
 * except for code generation and multi-step agents, which need at least mid.
 */
export const MIN_TIER: Record<QualityLevel, Record<TaskType, Tier>> = {
  frontier: {
    chat: "flagship",
    classification: "flagship",
    summarisation: "flagship",
    code: "flagship",
    rag: "flagship",
    agentic: "flagship",
  },
  good_enough: {
    chat: "mid",
    classification: "small",
    summarisation: "mid",
    code: "mid",
    rag: "mid",
    agentic: "mid",
  },
  cheapest: {
    chat: "small",
    classification: "small",
    summarisation: "small",
    code: "mid",
    rag: "small",
    agentic: "mid",
  },
};

/** Monthly savings thresholds that drive the honest messaging on the results page. */
export const BAND_THRESHOLDS = { high: 1000, low: 50 } as const;

export function describeAssumptions(o: EngineOptions): string[] {
  const easy = Math.round(o.routingEasyShare * 100);
  return [
    "Current cost is requests x average tokens x each model's published list price. No discounts are assumed.",
    "Levers are applied in a fixed order: model downgrade or smart routing (alternatives, never both), then prompt caching, then batch pricing, then the committed-capacity discount. Each saving is measured on the spend left by the step before it, so savings never overlap.",
    `Smart routing assumes ${easy}% of requests are easy enough for a cheaper model and ${100 - easy}% stay on your current model. Reading each request to route it is charged at the cheaper model's input price. This split is an assumption; test it on your own traffic.`,
    `Caching assumes ${Math.round(o.cacheHitRate * 100)}% of the repeated prefix is served from cache and the rest is a cache write (priced at the provider's write rate, or the normal input rate if none is published). Models without a published cache price get no caching saving.`,
    "Batch pricing applies only to the batch-eligible share of requests and only where the provider publishes batch prices. Batch and caching are combined only where a batch cache price is published; otherwise the cheaper of the two is used, never both.",
    `Committed capacity is Meterline's flat ${Math.round(o.committedDiscount * 100)}% discount on the spend that remains after every other step.`,
    "Quality suitability uses model tiers (flagship, mid-tier, smallest). The tier needed for each task is a judgement, not a benchmark result.",
    o.scope === "same_provider"
      ? "Alternatives are limited to models from the provider you already use, because cross-vendor quality equivalence is not established."
      : "Alternatives include other providers' models; quality equivalence across vendors is an assumption.",
    "Not modelled: long-context price tiers, context-cache storage fees, migration effort and any quality change from switching models.",
  ];
}