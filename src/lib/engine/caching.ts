import { cacheRulesFor, type CatalogModel, type ModelPricing } from "@/lib/catalog";

/** A 30-day month, in minutes. Requests are assumed spread evenly across it. */
export const MINUTES_PER_MONTH = 30 * 24 * 60;

export type CachingStatus =
  /** No repeated prefix was entered. */
  | "not_requested"
  /** Eligible and cheaper: a saving is claimed. */
  | "applied"
  /** The provider publishes no cache price for this model. */
  | "no_price"
  /** We hold a cache price but it is flagged unverified in the catalogue. */
  | "unverified_price"
  /** The provider's docs do not state the minimum prefix and/or the lifetime. */
  | "unverified_rules"
  /** The repeated prefix is shorter than the provider's minimum cacheable length. */
  | "below_min_prefix"
  /** Eligible, but at this request rate caching costs more than it saves. */
  | "not_cheaper";

export interface CachingAssessment {
  modelKey: string;
  modelName: string;
  status: CachingStatus;
  /** Effective hit rate used for standard traffic (0-1). 0 unless usable. */
  hitRate: number;
  /** One sentence saying why caching was or was not claimed. */
  detail: string;
}

export interface CacheTerms {
  /** May the engine claim a caching saving for this model and workload at all? */
  usable: boolean;
  status: CachingStatus;
  hitRate: number;
  batchHitRate: number;
  detail: string;
}

/**
 * Chance that the next request arrives before the cache entry expires, with
 * requests arriving at random (Poisson) at an even rate over the month and a
 * lifetime that is refreshed by every use. Rounded to 0.1%.
 */
export function reuseProbability(ttlMinutes: number, requestsPerMonth: number): number {
  if (requestsPerMonth <= 0) return 0;
  const perMinute = requestsPerMonth / MINUTES_PER_MONTH;
  return Math.round((1 - Math.exp(-ttlMinutes * perMinute)) * 1000) / 1000;
}

const none = (status: CachingStatus, detail: string): CacheTerms => ({
  usable: false,
  status,
  hitRate: 0,
  batchHitRate: 0,
  detail,
});

export interface CacheInput {
  model: CatalogModel;
  /** Pricing after unverified fields were removed. */
  pricing: ModelPricing;
  inputTokens: number;
  prefixPct: number;
  /** Requests per month this model receives in the plan. */
  requests: number;
  batchFrac: number;
  /** Ceiling hit rate (0-1) when the cache is always warm. */
  baseHitRate: number;
}

/** Decide whether caching can be claimed for one model, and at what hit rate. */
export function cacheTerms(i: CacheInput): CacheTerms {
  const name = i.model.displayName;
  if (i.prefixPct <= 0) return none("not_requested", "No repeated prefix was entered.");

  if (i.pricing.cacheReadPerM === null) {
    const reason = i.model.unverified?.cacheReadPerM;
    return reason
      ? none("unverified_price", `${name}: its cache price is unverified (${reason}), so no caching saving is claimed.`)
      : none("no_price", `${name}: no cache price is published, so no caching saving is claimed.`);
  }

  const rules = cacheRulesFor(i.model.key);
  if (!rules || rules.minPrefixTokens === null || rules.ttlMinutes === null) {
    const missing = [
      !rules || rules.minPrefixTokens === null ? "minimum cacheable prefix" : null,
      !rules || rules.ttlMinutes === null ? "cache lifetime" : null,
    ].filter(Boolean);
    return none(
      "unverified_rules",
      `${name}: the provider's docs do not state the ${missing.join(" or ")} for this model, so no caching saving is claimed.`,
    );
  }

  const prefixTokens = Math.round((i.inputTokens * i.prefixPct) / 100);
  if (prefixTokens < rules.minPrefixTokens) {
    return none(
      "below_min_prefix",
      `${name}: your repeated prefix is about ${prefixTokens.toLocaleString("en-US")} tokens, below the ${rules.minPrefixTokens.toLocaleString("en-US")}-token minimum the provider caches, so no caching saving is claimed.`,
    );
  }

  const realtime = i.requests * (1 - i.batchFrac);
  const hitRate = i.baseHitRate * reuseProbability(rules.ttlMinutes, realtime);
  const batchHitRate = i.baseHitRate * reuseProbability(rules.ttlMinutes, i.requests * i.batchFrac);
  const perMin = realtime / MINUTES_PER_MONTH;
  return {
    usable: true,
    status: "applied",
    hitRate,
    batchHitRate,
    detail: `${name}: prefix of about ${prefixTokens.toLocaleString("en-US")} tokens meets the ${rules.minPrefixTokens.toLocaleString("en-US")}-token minimum; at about ${perMin < 10 ? perMin.toFixed(2) : Math.round(perMin)} real-time requests per minute and a ${rules.ttlMinutes}-minute cache lifetime, the estimated hit rate is ${(hitRate * 100).toFixed(1)}%.`,
  };
}