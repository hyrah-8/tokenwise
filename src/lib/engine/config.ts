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

/**
 * Monthly savings thresholds (USD) that drive the honest messaging on the
 * results page. Applied to GENUINE optimization savings only: Meterline's
 * flat committed discount must never make a workload look "high savings".
 */
export const BAND_THRESHOLDS = { high: 1000, low: 50 } as const;

/** Genuine savings below this share of spend (percent) count as "already efficient". */
export const EFFICIENT_BELOW_PCT = 5;

export function describeAssumptions(o: EngineOptions): string[] {
  const easy = Math.round(o.routingEasyShare * 100);
  const lower = Math.max(0, easy - 20);
  const disc = Math.round(o.committedDiscount * 100);
  return [
    "Current cost is requests x average tokens x each model's published list price. No discounts are assumed.",
    `Savings are reported in two parts. Genuine optimization is what you can do yourself: a cheaper model or smart routing, prompt caching and batch pricing. Meterline's committed-capacity discount (a flat ${disc}% off whatever spend remains) is shown separately and never counted as optimization. The high/medium/low savings message is decided by genuine optimization only.`,
    "Levers are applied in a fixed order: model downgrade or smart routing (alternatives, never both), then prompt caching, then batch pricing, then the committed-capacity discount. Each saving is measured on the spend left by the step before it, so savings never overlap.",
    `Smart routing assumes ${easy}% of requests are easy enough for the cheaper model and ${100 - easy}% stay on your current model. This split is a planning assumption: it is not measured on your traffic and is not backed by a benchmark. Routing needs something to decide which request is easy, so the engine charges one read of every request's input at the cheaper model's input price. The report shows how the saving changes at ${lower}% easy, so you can see how much it depends on the split.`,
    `Prompt caching is claimed only for a model whose provider publishes a cache price, a minimum cacheable prefix and a cache lifetime. Your repeated prefix must reach that minimum. The hit rate is a ${Math.round(o.cacheHitRate * 100)}% ceiling scaled by the chance that the next request arrives before the cache expires (requests assumed random and evenly spread over a 30-day month, with one shared prefix; batch traffic is not counted as keeping the real-time cache warm). A miss is priced at the provider's cache-write rate, or the normal input rate if none is published. Models whose cache rules are not stated by the provider get no caching saving. Real traffic is uneven, so measure your own hit rate.`,
    "Batch pricing applies only to the batch-eligible share of requests and only where the provider publishes batch prices. Batch and caching are combined only where a batch cache price is published; otherwise the cheaper of the two is used, never both.",
    `Committed capacity is Meterline's flat ${disc}% discount on the spend that remains after every other step. It is a pricing offer, not an efficiency gain.`,
    "Quality suitability uses model tiers (flagship, mid-tier, smallest). The tier needed for each task is a judgement, not a benchmark result.",
    o.scope === "same_provider"
      ? "Alternatives are limited to models from the provider you already use, because cross-vendor quality equivalence is not established."
      : "Alternatives include other providers' models; quality equivalence across vendors is an assumption.",
    "A price that could not be verified (for example, two official pages disagree) is left out and the report says so; no saving is claimed from it.",
    "Not modelled: long-context price tiers, context-cache storage fees, the 1-hour and 12-hour cache options, migration effort and any quality change from switching models.",
  ];
}