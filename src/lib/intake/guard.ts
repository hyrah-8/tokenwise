import { getModel } from "@/lib/catalog/index";

/**
 * Abuse protection for the one place an LLM is called.
 *
 * Hard requirement: a visitor must not be able to spend more than $5/day on
 * our key. We cap at DAILY_BUDGET_USD (well under $5) and reserve a worst-case
 * cost BEFORE each call, so concurrent requests cannot overshoot the cap.
 *
 * NOTE: this store is in-memory, which is correct for a single server
 * instance. On serverless the counters are per-instance, so before launch the
 * `UsageStore` below is swapped for the shared database (same interface).
 */

export const INTAKE_MODEL_KEY = "anthropic-small";
export const DAILY_BUDGET_USD = 2;
export const MAX_OUTPUT_TOKENS = 900;
export const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 } as const;

/** Rough upper bound for prompt tokens (system prompt + 1,000 chars of input). */
const MAX_INPUT_TOKENS_ESTIMATE = 2200;

export interface UsageStore {
  /** Atomically add to today's spend; returns the new total. */
  addSpend(day: string, usd: number): number;
  getSpend(day: string): number;
  /** Record a hit for a key inside a window; returns hits including this one. */
  hit(key: string, now: number, windowMs: number): number;
}

export function createMemoryStore(): UsageStore {
  const spend = new Map<string, number>();
  const hits = new Map<string, number[]>();
  return {
    addSpend(day, usd) {
      const next = (spend.get(day) ?? 0) + usd;
      spend.set(day, next);
      return next;
    },
    getSpend: (day) => spend.get(day) ?? 0,
    hit(key, now, windowMs) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      recent.push(now);
      hits.set(key, recent);
      return recent.length;
    },
  };
}

export const defaultStore = createMemoryStore();

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Cost in USD for a token count, using the catalogue's published prices. */
export function costUsd(inputTokens: number, outputTokens: number): number {
  const p = getModel(INTAKE_MODEL_KEY)?.pricing;
  if (!p) return Number.POSITIVE_INFINITY; // unpriced model => refuse to spend
  return (inputTokens * p.inputPerM + outputTokens * p.outputPerM) / 1_000_000;
}

export const WORST_CASE_COST_USD = costUsd(MAX_INPUT_TOKENS_ESTIMATE, MAX_OUTPUT_TOKENS);

export type GuardDecision =
  | { allowed: true; reserved: number }
  | { allowed: false; reason: "rate_limited" | "budget_exhausted" };

export function checkAndReserve(
  ip: string,
  now: number = Date.now(),
  store: UsageStore = defaultStore,
): GuardDecision {
  if (store.hit(`ip:${ip}`, now, RATE_LIMIT.windowMs) > RATE_LIMIT.max) {
    return { allowed: false, reason: "rate_limited" };
  }
  const day = utcDay(now);
  if (store.getSpend(day) + WORST_CASE_COST_USD > DAILY_BUDGET_USD) {
    return { allowed: false, reason: "budget_exhausted" };
  }
  store.addSpend(day, WORST_CASE_COST_USD);
  return { allowed: true, reserved: WORST_CASE_COST_USD };
}

/** Replace the reservation with the real cost once usage is known. */
export function settle(
  reserved: number,
  actual: number | null,
  now: number = Date.now(),
  store: UsageStore = defaultStore,
): void {
  const delta = (actual ?? reserved) - reserved;
  if (delta !== 0) store.addSpend(utcDay(now), delta);
}
