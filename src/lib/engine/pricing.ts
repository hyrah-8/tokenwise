import type { ModelPricing } from "@/lib/catalog";

const PER_MILLION = 1_000_000;

export function batchAvailable(p: ModelPricing): boolean {
  return p.batchInputPerM !== null && p.batchOutputPerM !== null;
}

/** Plain list-price cost: tokens x published price. No discounts. */
export function listCost(
  p: ModelPricing,
  requests: number,
  inputTokens: number,
  outputTokens: number,
): number {
  return (
    (requests * inputTokens * p.inputPerM + requests * outputTokens * p.outputPerM) /
    PER_MILLION
  );
}

export interface SegmentOptions {
  /** 0-1 share of input tokens that is an identical repeated prefix. */
  prefixFrac: number;
  /** 0-1 share of requests that can use the batch API. */
  batchFrac: number;
  /** 0-1 share of the cacheable prefix served from cache on standard traffic. */
  hitRate: number;
  /** Same, for traffic sent through the batch API. */
  batchHitRate: number;
  cache: boolean;
  batch: boolean;
}

/** Input cost at standard rates, with prompt caching if it is published and cheaper. */
function standardInput(p: ModelPricing, tokens: number, o: SegmentOptions): number {
  const plain = (tokens * p.inputPerM) / PER_MILLION;
  if (!o.cache || p.cacheReadPerM === null) return plain;
  const prefix = tokens * o.prefixFrac;
  const rest = tokens - prefix;
  // Where a provider publishes no cache-write price, a miss costs the normal input rate.
  const write = p.cacheWritePerM ?? p.inputPerM;
  const cached =
    (rest * p.inputPerM +
      prefix * (o.hitRate * p.cacheReadPerM + (1 - o.hitRate) * write)) /
    PER_MILLION;
  return Math.min(plain, cached);
}

/**
 * Input cost on the batch API. Caching is combined with batch only when the
 * provider publishes a batch cache-read price; otherwise batch uses its plain
 * input price. A discount that is not published is never assumed.
 */
function batchInput(p: ModelPricing, tokens: number, o: SegmentOptions): number {
  const batchIn = p.batchInputPerM as number;
  const plain = (tokens * batchIn) / PER_MILLION;
  if (!o.cache || p.batchCacheReadPerM === null) return plain;
  const prefix = tokens * o.prefixFrac;
  const rest = tokens - prefix;
  const cached =
    (rest * batchIn +
      prefix * (o.batchHitRate * p.batchCacheReadPerM + (1 - o.batchHitRate) * batchIn)) /
    PER_MILLION;
  return Math.min(plain, cached);
}

/**
 * Monthly cost of sending `requests` to one model, under the given levers.
 * Batch-eligible requests take whichever is cheaper: the batch price or the
 * standard (possibly cached) price, so enabling batch can never raise cost.
 */
export function segmentCost(
  p: ModelPricing,
  requests: number,
  inputTokens: number,
  outputTokens: number,
  o: SegmentOptions,
): number {
  const standard = (reqs: number) =>
    standardInput(p, reqs * inputTokens, o) +
    (reqs * outputTokens * p.outputPerM) / PER_MILLION;

  if (!o.batch || !batchAvailable(p) || o.batchFrac <= 0) return standard(requests);

  const batchReqs = requests * o.batchFrac;
  const batchCost =
    batchInput(p, batchReqs * inputTokens, o) +
    (batchReqs * outputTokens * (p.batchOutputPerM as number)) / PER_MILLION;
  return standard(requests - batchReqs) + Math.min(standard(batchReqs), batchCost);
}