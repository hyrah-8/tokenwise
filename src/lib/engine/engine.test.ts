import { describe, expect, it } from "vitest";
import { MODELS, isPriced } from "@/lib/catalog";
import {
  QUALITY_LEVELS,
  TASK_TYPES,
  type Workload,
} from "@/lib/workload/types";
import { LEVER_ORDER, UnpricedModelError, analyzeWorkloads } from "./index";

/**
 * Reference workload: 100,000 requests x 1,000 input x 500 output tokens
 * = 100M input tokens and 50M output tokens per month.
 */
const wl = (over: Partial<Workload> = {}): Workload => ({
  id: "w1",
  provider: "openai",
  modelKey: "openai-flagship",
  monthlyRequests: 100_000,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "chat",
  quality: "frontier",
  repeatedPrefixPct: 0,
  batchEligiblePct: 0,
  ...over,
});

const FABLE = { provider: "anthropic", modelKey: "anthropic-flagship" } as const;
const run = (w: Workload, opts = {}) => analyzeWorkloads([w], opts).lines[0];

describe("current monthly cost", () => {
  it("is tokens x published list price", () => {
    // GPT-6.3 Astra: $8 in / $40 out per 1M. 100M x 8 + 50M x 40 = 800 + 2,000.
    expect(run(wl()).currentMonthly).toBeCloseTo(2800, 6);
  });

  it("sums across several workloads", () => {
    const r = analyzeWorkloads([
      wl({ id: "a" }),
      // Gemini 2.5 Flash-Lite: $0.10 / $0.40. 100M x 0.10 + 50M x 0.40 = 10 + 20.
      wl({ id: "b", provider: "google", modelKey: "google-small" }),
    ]);
    expect(r.totals.currentMonthly).toBeCloseTo(2830, 6);
    expect(r.lines).toHaveLength(2);
  });

  it("is unaffected by caching or batch settings", () => {
    const plain = run(wl()).currentMonthly;
    expect(run(wl({ repeatedPrefixPct: 80, batchEligiblePct: 100 })).currentMonthly).toBe(plain);
  });

  it("refuses to cost a model with no published price", () => {
    expect(() => run(wl({ provider: "groq", modelKey: "groq-mid" }))).toThrow(UnpricedModelError);
  });
});

describe("model downgrade", () => {
  const good = wl({ ...FABLE, quality: "good_enough" }); // Fable 5.2: $8 / $40

  it("switches to the cheapest model that meets the quality tier", () => {
    const l = run(good);
    // Fable list = 2,800. Sonnet 5.5 ($2 / $10) = 200 + 500 = 700. Haiku is below "mid".
    expect(l.strategy).toBe("downgrade");
    expect(l.segments).toEqual([{ modelKey: "anthropic-mid", share: 1 }]);
    expect(l.levers.downgrade).toBeCloseTo(2100, 6);
    expect(l.levers.routing).toBe(0);
  });

  it("applies the 20% committed discount last, on the remaining spend", () => {
    const l = run(good);
    expect(l.levers.committed).toBeCloseTo(700 * 0.2, 6);
    expect(l.optimizedMonthly).toBeCloseTo(560, 6);
    expect(l.monthlySavings).toBeCloseTo(2240, 6);
  });

  it("never downgrades when the user must stay frontier", () => {
    const l = run(wl({ ...FABLE, quality: "frontier" }));
    expect(l.strategy).toBe("none");
    expect(l.levers.downgrade).toBe(0);
    expect(l.levers.routing).toBe(0);
    expect(l.optimizedMonthly).toBeCloseTo(2800 * 0.8, 6); // only the committed discount
  });

  it("allows the smallest model for simple classification when cheapest is fine", () => {
    const l = run(wl({ ...FABLE, quality: "cheapest", taskType: "classification" }));
    expect(l.segments).toEqual([{ modelKey: "anthropic-small", share: 1 }]);
  });

  it("keeps code generation at mid-tier or better even when cheapest is fine", () => {
    const l = run(wl({ ...FABLE, quality: "cheapest", taskType: "code" }));
    expect(l.segments).toEqual([{ modelKey: "anthropic-mid", share: 1 }]);
  });

  it("does not recommend anything when the current model is already the cheapest suitable one", () => {
    const l = run(wl({ provider: "anthropic", modelKey: "anthropic-small", quality: "cheapest", taskType: "chat" }));
    expect(l.strategy).toBe("none");
    expect(l.levers.downgrade + l.levers.routing).toBe(0);
  });

  it("stays within the user's provider by default, and can widen the scope on request", () => {
    // OpenAI Luna ($0.10 / $0.50, list = 35) is the cheapest OpenAI model, so nothing to do inside OpenAI.
    const w = wl({ provider: "openai", modelKey: "openai-small", quality: "cheapest" });
    const same = run(w);
    expect(same.strategy).toBe("none");
    expect(same.segments).toEqual([{ modelKey: "openai-small", share: 1 }]);

    // Widening the scope finds cheaper models elsewhere (e.g. Ministral 3B at $0.10 / $0.10, list = 15).
    const wide = run(w, { scope: "any_provider" });
    expect(wide.strategy).toBe("downgrade");
    const target = MODELS.find((m) => m.key === wide.segments[0].modelKey)!;
    expect(target.provider).not.toBe("openai");
    expect(wide.optimizedMonthly).toBeLessThan(same.optimizedMonthly);
  });
});

describe("prompt caching", () => {
  it("uses the published cache-read price, with misses priced as cache writes", () => {
    // OpenAI needs a 1,024-token prefix, so use a 1,200-token prompt that is all prefix.
    const l = run(wl({ inputTokens: 1200, repeatedPrefixPct: 100 }));
    // Astra: cache read $0.40; a miss is a cache WRITE at 1.25x input = $10 (OpenAI caching guide).
    // 120M prefix tokens x (0.9 x 0.40 + 0.1 x 10 = 1.36) = 163.2 vs 120M x 8 = 960 -> saves 796.8.
    expect(l.levers.caching).toBeCloseTo(796.8, 6);
  });

  it("charges the provider's cache-write price where one is published", () => {
    // 60% of 1,000 tokens = 600, above Anthropic's 512-token minimum (500 would be too short).
    const l = run(wl({ ...FABLE, repeatedPrefixPct: 60 }));
    // Fable: read $0.20, 5-min write $10. 40M x 8 = 320; 60M x (0.18 + 1.0 = 1.18) = 70.8 -> 390.8 vs 800.
    expect(l.levers.caching).toBeCloseTo(409.2, 6);
  });

  it("is zero with no repeated prefix", () => {
    expect(run(wl({ repeatedPrefixPct: 0 })).levers.caching).toBe(0);
  });

  it("claims nothing for a model with no published cache price", () => {
    const l = run(wl({ provider: "groq", modelKey: "groq-flagship", repeatedPrefixPct: 80 }));
    expect(l.levers.caching).toBe(0);
    expect(l.notes.join(" ")).toMatch(/no cache price is published/);
  });
});

describe("batch pricing", () => {
  it("applies the published batch rates to the batch-eligible share only", () => {
    // Astra batch: $4 in / $20 out. All traffic batch: 100M x 4 + 50M x 20 = 1,400 vs 2,800.
    expect(run(wl({ batchEligiblePct: 100 })).levers.batch).toBeCloseTo(1400, 6);
    expect(run(wl({ batchEligiblePct: 50 })).levers.batch).toBeCloseTo(700, 6);
  });

  it("is zero when nothing is batch-eligible", () => {
    expect(run(wl({ batchEligiblePct: 0 })).levers.batch).toBe(0);
  });

  it("claims nothing where the provider publishes no batch price", () => {
    const l = run(wl({ provider: "mistral", modelKey: "mistral-flagship", batchEligiblePct: 100 }));
    expect(l.levers.batch).toBe(0);
    expect(l.notes.join(" ")).toMatch(/no batch price is published/);
  });

  it("does not stack batch with caching when no batch cache price is published", () => {
    // Fable, 60% prefix, ALL traffic batch: no real-time request keeps the 5-minute cache warm, so
    // caching claims 0, and batch (no published batch cache price) uses plain batch: 1,400 vs 2,800.
    // Either way the two are never combined on the same tokens.
    const l = run(wl({ ...FABLE, repeatedPrefixPct: 60, batchEligiblePct: 100 }));
    expect(l.levers.caching).toBeCloseTo(0, 6);
    expect(l.levers.batch).toBeCloseTo(1400, 6);
    expect(l.notes.join(" ")).toMatch(/not stacked/);
  });

  it("never lets batch raise the cost", () => {
    for (const m of MODELS.filter(isPriced)) {
      const l = run(wl({ provider: m.provider, modelKey: m.key, repeatedPrefixPct: 90, batchEligiblePct: 100 }));
      expect(l.levers.batch).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("smart routing", () => {
  // Sonnet 5.5 is already the cheapest model that is "mid" or better, so only routing can help.
  const mid = wl({ provider: "anthropic", modelKey: "anthropic-mid", quality: "good_enough" });

  it("uses a clearly stated 60/40 split and charges for reading each request", () => {
    const l = run(mid);
    // Sonnet list = 200 + 500 = 700. Haiku list = 10 + 25 = 35.
    // 60% on Haiku = 21; 40% on Sonnet = 280; routing reads 100M tokens at Haiku's $0.10 = 10. Total 311.
    expect(l.strategy).toBe("routing");
    expect(l.segments).toEqual([
      { modelKey: "anthropic-small", share: 0.6 },
      { modelKey: "anthropic-mid", share: 0.4 },
    ]);
    expect(l.levers.routing).toBeCloseTo(700 - 311, 6);
    expect(l.levers.downgrade).toBe(0);
  });

  it("honours a different split passed as an option", () => {
    const l = run(mid, { routingEasyShare: 0.8 });
    // 0.8 x 35 + 0.2 x 700 + 10 = 28 + 140 + 10 = 178
    expect(l.levers.routing).toBeCloseTo(700 - 178, 6);
  });

  it("is never offered when the user must stay frontier", () => {
    expect(run(wl({ ...FABLE, quality: "frontier" })).levers.routing).toBe(0);
  });

  it("states the split in the report assumptions", () => {
    expect(analyzeWorkloads([mid]).assumptions.join(" ")).toMatch(/60% of requests/);
  });
});

describe("no double counting", () => {
  it("applies caching on the model you switch TO, not the one you replaced", () => {
    // Fable -> Sonnet. Sonnet: read $0.10, write $2.50. 40M x 2 = 80; 60M x (0.09 + 0.25 = 0.34) = 20.4 -> 100.4 vs 200.
    // Caching saves 99.6. Had it been counted on Fable it would have been 409.2.
    const l = run(wl({ ...FABLE, quality: "good_enough", repeatedPrefixPct: 60 }));
    expect(l.strategy).toBe("downgrade");
    expect(l.levers.caching).toBeCloseTo(99.6, 6);
  });

  it("never applies downgrade and routing together", () => {
    const l = run(wl({ ...FABLE, quality: "good_enough" }));
    expect(l.strategy).toBe("downgrade");
    expect(l.levers.routing).toBe(0);
    // The unused alternative is reported for transparency but not counted.
    expect(l.alternative?.kind).toBe("routing");
    expect(l.alternative!.totalSavings).toBeLessThan(l.monthlySavings);
    expect(l.monthlySavings).toBeCloseTo(l.levers.downgrade + l.levers.caching + l.levers.batch + l.levers.committed, 6);
  });

  it("makes the five lever savings add up exactly to total savings, for every model and setting", () => {
    let checked = 0;
    for (const m of MODELS.filter(isPriced)) {
      for (const quality of QUALITY_LEVELS) {
        for (const taskType of TASK_TYPES) {
          for (const repeatedPrefixPct of [0, 60, 100]) {
            for (const batchEligiblePct of [0, 40, 100]) {
              for (const scope of ["same_provider", "any_provider"] as const) {
                const w = wl({ provider: m.provider, modelKey: m.key, quality, taskType, repeatedPrefixPct, batchEligiblePct });
                const l = run(w, { scope });
                const sum = LEVER_ORDER.reduce((t, k) => t + l.levers[k], 0);
                expect(sum).toBeCloseTo(l.currentMonthly - l.optimizedMonthly, 6);
                expect(sum).toBeCloseTo(l.monthlySavings, 6);
                for (const k of LEVER_ORDER) expect(l.levers[k]).toBeGreaterThanOrEqual(-1e-9);
                expect(l.levers.downgrade * l.levers.routing).toBe(0); // mutually exclusive
                expect(l.optimizedMonthly).toBeLessThanOrEqual(l.currentMonthly + 1e-9);
                expect(l.optimizedMonthly).toBeGreaterThanOrEqual(0);
                checked++;
              }
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  }, 15000);

  it("totals equal the sum of the lines, and annual is exactly 12x monthly", () => {
    const r = analyzeWorkloads([
      wl({ id: "a", ...FABLE, quality: "good_enough", repeatedPrefixPct: 50 }),
      wl({ id: "b", batchEligiblePct: 100 }),
    ]);
    const sum = r.lines.reduce((t, l) => t + l.monthlySavings, 0);
    expect(r.totals.monthlySavings).toBeCloseTo(sum, 6);
    expect(r.totals.annualSavings).toBeCloseTo(r.totals.monthlySavings * 12, 6);
    expect(r.totals.optimizedMonthly).toBeCloseTo(r.totals.currentMonthly - r.totals.monthlySavings, 6);
    const leverSum = LEVER_ORDER.reduce((t, k) => t + r.totals.byLever[k], 0);
    expect(leverSum).toBeCloseTo(r.totals.monthlySavings, 6);
  });

  it("is deterministic: the same input always gives the same report", () => {
    const input = [wl({ ...FABLE, quality: "good_enough", repeatedPrefixPct: 70, batchEligiblePct: 30 })];
    expect(analyzeWorkloads(input)).toEqual(analyzeWorkloads(input));
  });
});

describe("honest outcomes", () => {
  it("reports a low band when a setup is already efficient", () => {
    const tiny = wl({ provider: "google", modelKey: "google-small", monthlyRequests: 1000, quality: "cheapest" });
    const r = analyzeWorkloads([tiny]);
    expect(r.totals.band).toBe("low");
  });

  it("reports a high band for large savings", () => {
    expect(analyzeWorkloads([wl({ ...FABLE, quality: "good_enough" })]).totals.band).toBe("high");
  });

  it("returns an empty, zeroed report for no workloads", () => {
    const r = analyzeWorkloads([]);
    expect(r.totals.currentMonthly).toBe(0);
    expect(r.totals.savingsPct).toBe(0);
  });

  it("warns when the current model is below the requested quality tier", () => {
    const l = run(wl({ provider: "anthropic", modelKey: "anthropic-small", quality: "frontier" }));
    expect(l.strategy).toBe("none");
    expect(l.notes.join(" ")).toMatch(/frontier quality/);
  });

  it("lists up to three options, best first", () => {
    const l = run(wl({ ...FABLE, quality: "good_enough" }));
    expect(l.options.length).toBeGreaterThan(0);
    expect(l.options.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < l.options.length; i++) {
      expect(l.options[i].optimizedMonthly).toBeGreaterThanOrEqual(l.options[i - 1].optimizedMonthly);
    }
    expect(l.options[0].optimizedMonthly).toBeCloseTo(l.optimizedMonthly, 6);
  });
});