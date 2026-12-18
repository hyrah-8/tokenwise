import { describe, expect, it } from "vitest";
import {
  DAILY_BUDGET_USD,
  RATE_LIMIT,
  WORST_CASE_COST_USD,
  checkAndReserve,
  costUsd,
  createMemoryStore,
  settle,
  utcDay,
} from "./guard";

const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

describe("intake abuse protection", () => {
  it("keeps the daily cap well under the $5/day hard limit", () => {
    expect(DAILY_BUDGET_USD).toBeLessThan(5);
  });

  it("prices calls from the catalogue, not a hardcoded number", () => {
    // Haiku 5.5: $0.10 in / $0.50 out per 1M tokens.
    expect(costUsd(1_000_000, 0)).toBeCloseTo(0.1);
    expect(costUsd(0, 1_000_000)).toBeCloseTo(0.5);
    expect(WORST_CASE_COST_USD).toBeGreaterThan(0);
  });

  it("rate-limits a single IP inside the window", () => {
    const store = createMemoryStore();
    for (let i = 0; i < RATE_LIMIT.max; i++) {
      expect(checkAndReserve("1.1.1.1", NOW + i, store).allowed).toBe(true);
    }
    const blocked = checkAndReserve("1.1.1.1", NOW + 10, store);
    expect(blocked).toEqual({ allowed: false, reason: "rate_limited" });
    // A different visitor is unaffected.
    expect(checkAndReserve("2.2.2.2", NOW + 10, store).allowed).toBe(true);
  });

  it("allows the IP again after the window passes", () => {
    const store = createMemoryStore();
    for (let i = 0; i < RATE_LIMIT.max; i++) checkAndReserve("1.1.1.1", NOW, store);
    expect(checkAndReserve("1.1.1.1", NOW + RATE_LIMIT.windowMs + 1, store).allowed).toBe(true);
  });

  it("stops spending once the daily budget is reached and never overshoots", () => {
    const store = createMemoryStore();
    let allowed = 0;
    // Many distinct IPs so only the budget (not the per-IP limit) can stop us.
    for (let i = 0; i < 100_000; i++) {
      const d = checkAndReserve(`ip-${i}`, NOW, store);
      if (d.allowed) allowed++;
      else {
        expect(d.reason).toBe("budget_exhausted");
        break;
      }
    }
    expect(allowed).toBeGreaterThan(0);
    expect(store.getSpend(utcDay(NOW))).toBeLessThanOrEqual(DAILY_BUDGET_USD);
  });

  it("budget resets on a new UTC day", () => {
    const store = createMemoryStore();
    store.addSpend(utcDay(NOW), DAILY_BUDGET_USD);
    expect(checkAndReserve("a", NOW, store)).toMatchObject({ allowed: false });
    expect(checkAndReserve("a", NOW + 24 * 3600 * 1000, store).allowed).toBe(true);
  });

  it("settles the reservation to the real cost, or keeps worst case if unknown", () => {
    const store = createMemoryStore();
    const d = checkAndReserve("a", NOW, store);
    if (!d.allowed) throw new Error("expected allowed");
    settle(d.reserved, 0.0001, NOW, store);
    expect(store.getSpend(utcDay(NOW))).toBeCloseTo(0.0001);

    const store2 = createMemoryStore();
    const d2 = checkAndReserve("a", NOW, store2);
    if (!d2.allowed) throw new Error("expected allowed");
    settle(d2.reserved, null, NOW, store2);
    expect(store2.getSpend(utcDay(NOW))).toBeCloseTo(WORST_CASE_COST_USD);
  });
});
