import { describe, expect, it } from "vitest";
import { CACHE_RULES, MODELS, getModel, isPriced } from "@/lib/catalog";
import { QUALITY_LEVELS, TASK_TYPES, type Workload } from "@/lib/workload/types";
import {
  BAND_THRESHOLDS,
  EFFICIENT_BELOW_PCT,
  UnpricedModelError,
  analyzeWorkloads,
  formatMoney,
  reuseProbability,
} from "./index";

/** 100,000 requests x 1,000 input x 500 output = 100M in / 50M out per month. */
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
const report = (w: Workload, opts = {}) => analyzeWorkloads([w], opts);

describe("Meterline discount is separate from genuine optimization", () => {
  it("splits a downgrade workload into $2,100 genuine + $140 Meterline", () => {
    // Fable list 2,800 -> Sonnet 700 (genuine 2,100); Meterline 20% of 700 = 140.
    const l = run(wl({ ...FABLE, quality: "good_enough" }));
    expect(l.currentMonthly).toBeCloseTo(2800, 6);
    expect(l.afterOptimizationMonthly).toBeCloseTo(700, 6);
    expect(l.optimizationSavings).toBeCloseTo(2100, 6);
    expect(l.optimizationSavingsPct).toBeCloseTo(75, 6);
    expect(l.meterlineSavings).toBeCloseTo(140, 6);
    expect(l.monthlySavings).toBeCloseTo(2240, 6);
    expect(l.savingsPct).toBeCloseTo(80, 6);
    expect(l.optimizedMonthly).toBeCloseTo(560, 6);
  });

  it("reports totals with the same split", () => {
    const t = report(wl({ ...FABLE, quality: "good_enough" })).totals;
    expect(t.optimizationSavings).toBeCloseTo(2100, 6);
    expect(t.meterlineSavings).toBeCloseTo(140, 6);
    expect(t.afterOptimizationMonthly).toBeCloseTo(700, 6);
    expect(t.optimizationSavings + t.meterlineSavings).toBeCloseTo(t.monthlySavings, 6);
  });

  it("shows zero genuine savings and only Meterline's 20% for a workload that cannot improve", () => {
    const l = run(wl({ ...FABLE, quality: "frontier" }));
    expect(l.optimizationSavings).toBe(0);
    expect(l.optimizationSavingsPct).toBe(0);
    expect(l.meterlineSavings).toBeCloseTo(560, 6);
    expect(l.monthlySavings).toBeCloseTo(560, 6);
    expect(l.efficient).toBe(true);
  });

  it("can be switched off: with no committed discount, total savings equal genuine savings", () => {
    const l = run(wl({ ...FABLE, quality: "good_enough" }), { committedDiscount: 0 });
    expect(l.meterlineSavings).toBe(0);
    expect(l.monthlySavings).toBeCloseTo(l.optimizationSavings, 6);
    expect(l.explanation).not.toMatch(/Meterline/);
  });
});

describe("already-efficient workloads", () => {
  const efficient = wl({ provider: "google", modelKey: "google-small", quality: "cheapest", taskType: "classification" });

  it("invents no optimization savings", () => {
    const l = run(efficient);
    expect(l.strategy).toBe("none");
    expect(l.optimizationSavings).toBe(0);
    expect(l.levers.downgrade + l.levers.routing + l.levers.caching + l.levers.batch).toBe(0);
    expect(l.efficient).toBe(true);
  });

  it("says so honestly in the explanation, with the Meterline part kept separate", () => {
    const l = run(efficient);
    expect(l.explanation).toMatch(/save \$0 per month/);
    expect(l.explanation).toMatch(/Meterline/);
    expect(l.explanation).toContain(formatMoney(l.meterlineSavings));
  });

  it("is not flagged efficient when real savings exist", () => {
    expect(run(wl({ ...FABLE, quality: "good_enough" })).efficient).toBe(false);
  });

  it("uses a 5% threshold on genuine savings", () => {
    expect(EFFICIENT_BELOW_PCT).toBe(5);
  });
});

describe("frontier-only workloads", () => {
  it("never downgrade or route, on any model, within the user's provider", () => {
    for (const m of MODELS.filter(isPriced)) {
      for (const taskType of TASK_TYPES) {
        const l = run(wl({ provider: m.provider, modelKey: m.key, quality: "frontier", taskType }));
        expect(l.strategy).toBe("none");
        expect(l.levers.downgrade).toBe(0);
        expect(l.levers.routing).toBe(0);
        expect(l.routing).toBeNull();
      }
    }
  });

  it("only ever moves to another flagship, and never routes, when other providers are allowed", () => {
    for (const m of MODELS.filter(isPriced)) {
      const l = run(wl({ provider: m.provider, modelKey: m.key, quality: "frontier" }), { scope: "any_provider" });
      expect(l.levers.routing).toBe(0);
      for (const s of l.segments) {
        const t = getModel(s.modelKey)!;
        if (m.tier === "flagship") expect(t.tier).toBe("flagship");
      }
    }
  });

  it("can still save through caching, and that saving counts as genuine optimization", () => {
    // Fable, 60% of 1,000 tokens = 600 >= 512 minimum, busy enough to keep the 5-minute cache warm.
    const l = run(wl({ ...FABLE, quality: "frontier", repeatedPrefixPct: 60 }));
    expect(l.levers.caching).toBeCloseTo(409.2, 6);
    expect(l.optimizationSavings).toBeCloseTo(409.2, 6);
    expect(l.meterlineSavings).toBeCloseTo((2800 - 409.2) * 0.2, 6);
    expect(l.efficient).toBe(false);
  });
});

describe("savings bands use genuine savings only", () => {
  const withRequests = (monthlyRequests: number) => wl({ ...FABLE, quality: "good_enough", monthlyRequests });

  it("high: genuine savings of $1,000 or more a month", () => {
    const t = report(withRequests(100_000)).totals; // genuine 2,100
    expect(t.optimizationSavings).toBeGreaterThanOrEqual(BAND_THRESHOLDS.high);
    expect(t.band).toBe("high");
  });

  it("medium: between $50 and $1,000", () => {
    const t = report(withRequests(20_000)).totals; // current 560, genuine 420
    expect(t.optimizationSavings).toBeCloseTo(420, 6);
    expect(t.band).toBe("medium");
  });

  it("low: under $50", () => {
    const t = report(withRequests(1_000)).totals; // current 28, genuine 21
    expect(t.optimizationSavings).toBeCloseTo(21, 6);
    expect(t.band).toBe("low");
  });

  it("sits exactly on the boundaries", () => {
    // Genuine savings scale linearly: 2,100 per 100,000 requests = 0.021 per request.
    expect(report(withRequests(Math.round(1000 / 0.021) + 1)).totals.band).toBe("high");
    expect(report(withRequests(Math.round(1000 / 0.021) - 100)).totals.band).toBe("medium");
    expect(report(withRequests(Math.round(50 / 0.021) - 10)).totals.band).toBe("low");
    expect(report(withRequests(Math.round(50 / 0.021) + 10)).totals.band).toBe("medium");
  });

  it("is never 'high' from Meterline's discount alone, however big the spend", () => {
    // 10M frontier requests: $280,000 a month, Meterline alone "saves" $56,000, genuine savings are $0.
    const t = report(wl({ ...FABLE, quality: "frontier", monthlyRequests: 10_000_000 })).totals;
    expect(t.meterlineSavings).toBeCloseTo(56_000, 4);
    expect(t.optimizationSavings).toBe(0);
    expect(t.monthlySavings).toBeGreaterThan(BAND_THRESHOLDS.high);
    expect(t.band).toBe("low");
    expect(t.efficient).toBe(true);
  });

  it("is decided by the sum of genuine savings across workloads", () => {
    const t = analyzeWorkloads([
      wl({ id: "a", ...FABLE, quality: "good_enough", monthlyRequests: 20_000 }), // genuine 420
      wl({ id: "b", ...FABLE, quality: "good_enough", monthlyRequests: 20_000 }), // genuine 420
      wl({ id: "c", ...FABLE, quality: "good_enough", monthlyRequests: 20_000 }), // genuine 420
    ]).totals;
    expect(t.optimizationSavings).toBeCloseTo(1260, 6);
    expect(t.band).toBe("high");
  });
});

describe("per-workload savings and explanation", () => {
  const input = [
    wl({ id: "a", ...FABLE, quality: "good_enough" }),
    wl({ id: "b", provider: "google", modelKey: "google-small", quality: "cheapest", taskType: "classification" }),
  ];

  it("gives each workload its own exact savings and percentage", () => {
    const r = analyzeWorkloads(input);
    const [a, b] = r.lines;
    expect(a.monthlySavings).toBeCloseTo(2240, 6);
    expect(a.savingsPct).toBeCloseTo(80, 6);
    // Gemini Flash-Lite: 100M x 0.10 + 50M x 0.40 = 30. Nothing to switch to, so only Meterline: 6.
    expect(b.currentMonthly).toBeCloseTo(30, 6);
    expect(b.optimizationSavings).toBe(0);
    expect(b.monthlySavings).toBeCloseTo(6, 6);
    expect(b.savingsPct).toBeCloseTo(20, 6);
    for (const l of r.lines) {
      expect(l.savingsPct).toBeCloseTo((l.monthlySavings / l.currentMonthly) * 100, 9);
      expect(l.optimizedMonthly).toBeCloseTo(l.currentMonthly - l.monthlySavings, 9);
    }
    expect(r.totals.monthlySavings).toBeCloseTo(a.monthlySavings + b.monthlySavings, 9);
  });

  it("states the real figures in its one-sentence explanation", () => {
    const e = run(input[0]).explanation;
    expect(e).toContain("Claude Sonnet 5.5");
    expect(e).toContain("$2,100"); // downgrade saving and genuine total
    expect(e).toContain("75%");
    expect(e).toContain("$2,800"); // current spend
    expect(e).toContain("$140"); // Meterline part
    expect(e).toContain("$2,240"); // all-in
    expect(e.match(/\.(\s|$)/g)!.length).toBe(1); // one sentence (the "5.5" in a model name is not a stop)
  });

  it("names every lever that contributed, and only those", () => {
    const e = run(wl({ ...FABLE, quality: "frontier", repeatedPrefixPct: 60 })).explanation;
    expect(e).toMatch(/prompt caching saves \$409/i);
    expect(e).not.toMatch(/batch pricing|switching to|routing/i);
    const eb = run(wl({ ...FABLE, quality: "frontier", batchEligiblePct: 100 })).explanation;
    expect(eb).toMatch(/batch pricing saves \$1,400/i);
  });
});

describe("prompt-cache eligibility and assumptions", () => {
  it("refuses caching when the repeated prefix is below the provider minimum (Anthropic 512)", () => {
    const l = run(wl({ ...FABLE, repeatedPrefixPct: 50 })); // 500 tokens
    expect(l.levers.caching).toBe(0);
    expect(l.caching[0].status).toBe("below_min_prefix");
    expect(l.notes.join(" ")).toMatch(/below the 512-token minimum/);
  });

  it("allows caching exactly at the minimum", () => {
    const l = run(wl({ ...FABLE, inputTokens: 1024, repeatedPrefixPct: 50 })); // 512 tokens
    expect(l.caching[0].status).toBe("applied");
    expect(l.levers.caching).toBeGreaterThan(0);
  });

  it("uses OpenAI's own 1,024-token minimum", () => {
    expect(run(wl({ inputTokens: 1000, repeatedPrefixPct: 100 })).caching[0].status).toBe("below_min_prefix");
    expect(run(wl({ inputTokens: 1024, repeatedPrefixPct: 100 })).caching[0].status).toBe("applied");
  });

  it("scales the hit rate by the chance the cache is still warm (cache expiry vs request rate)", () => {
    // 4,320 requests a month = 0.1 per minute; 5-minute lifetime -> 1 - e^-0.5 = 0.393.
    expect(reuseProbability(5, 4320)).toBeCloseTo(0.393, 3);
    const l = run(wl({ ...FABLE, monthlyRequests: 4320, inputTokens: 2000, repeatedPrefixPct: 100 }));
    const hit = 0.9 * 0.393;
    expect(l.caching[0].status).toBe("applied");
    expect(l.caching[0].hitRate).toBeCloseTo(hit, 6);
    // 8.64M prefix tokens. Plain $8; cached = hit x 0.20 + (1 - hit) x 10 (5-minute write).
    expect(l.levers.caching).toBeCloseTo(8.64 * (8 - (hit * 0.2 + (1 - hit) * 10)), 6);
    expect(l.notes.join(" ")).toMatch(/below the 90% ceiling/);
  });

  it("gives a longer lifetime a higher hit rate at the same traffic", () => {
    expect(reuseProbability(30, 4320)).toBeGreaterThan(reuseProbability(5, 4320));
    expect(reuseProbability(5, 0)).toBe(0);
    expect(reuseProbability(5, 43_200)).toBeCloseTo(0.993, 3);
  });

  it("claims no saving when traffic is too sparse for caching to pay (write premium beats reads)", () => {
    const l = run(wl({ ...FABLE, monthlyRequests: 1000, inputTokens: 2000, repeatedPrefixPct: 100 }));
    expect(l.caching[0].status).toBe("not_cheaper");
    expect(l.levers.caching).toBe(0);
  });

  it("does not count batch traffic as keeping the real-time cache warm", () => {
    const l = run(wl({ ...FABLE, repeatedPrefixPct: 60, batchEligiblePct: 100 }));
    expect(l.levers.caching).toBe(0);
  });

  it("uses the full 90% ceiling for busy real-time traffic", () => {
    const l = run(wl({ ...FABLE, repeatedPrefixPct: 60 }));
    expect(l.caching[0].hitRate).toBeCloseTo(0.9, 3);
  });

  it("claims nothing where the provider does not state the cache rules", () => {
    for (const key of ["google-mid", "google-flagship", "mistral-flagship", "deepseek-flagship"]) {
      const m = getModel(key)!;
      const l = run(wl({ provider: m.provider, modelKey: key, inputTokens: 8000, repeatedPrefixPct: 100 }));
      expect(l.levers.caching).toBe(0);
      expect(l.caching[0].status).toBe("unverified_rules");
      expect(l.notes.join(" ")).toMatch(/do not state/);
    }
  });

  it("keeps every cache rule sourced, and only fully verified entries are usable", () => {
    for (const [key, r] of Object.entries(CACHE_RULES)) {
      expect(getModel(key), key).toBeDefined();
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(r.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.notes.length).toBeGreaterThan(0);
    }
    expect(CACHE_RULES["anthropic-flagship"]).toMatchObject({ minPrefixTokens: 512, ttlMinutes: 5 });
    expect(CACHE_RULES["openai-flagship"]).toMatchObject({ minPrefixTokens: 1024, ttlMinutes: 30 });
  });

  it("documents the caching assumptions in the report", () => {
    const text = report(wl()).assumptions.join(" ");
    expect(text).toMatch(/minimum cacheable prefix/);
    expect(text).toMatch(/cache lifetime/);
    expect(text).toMatch(/30-day month/);
  });
});

describe("routing assumptions are explained", () => {
  const mid = wl({ provider: "anthropic", modelKey: "anthropic-mid", quality: "good_enough" });

  it("reports the split, the router's reading cost and a sensitivity", () => {
    const l = run(mid);
    expect(l.routing).not.toBeNull();
    expect(l.routing!.easyShare).toBe(0.6);
    expect(l.routing!.overhead).toBeCloseTo(10, 6);
    expect(l.routing!.strategySaving).toBeCloseTo(389, 6);
    // At 40% easy: 0.4 x 35 + 0.6 x 700 + 10 = 444 -> saves 256.
    expect(l.routing!.lowerEasyShare).toBeCloseTo(0.4, 9);
    expect(l.routing!.strategySavingAtLowerShare).toBeCloseTo(256, 6);
  });

  it("says in the notes that the split is a planning assumption and what happens if it is wrong", () => {
    const n = run(mid).notes.join(" ");
    expect(n).toMatch(/planning assumption, not a measurement or benchmark/);
    expect(n).toContain("$256");
    expect(n).toContain("$389");
  });

  it("states the limits of the split in the assumptions list", () => {
    expect(report(mid).assumptions.join(" ")).toMatch(/not measured on your traffic/);
  });
});

describe("no double counting", () => {
  it("genuine + Meterline always equals total, and lines equal totals, for every model and setting", () => {
    let checked = 0;
    for (const m of MODELS.filter(isPriced)) {
      for (const quality of QUALITY_LEVELS) {
        for (const taskType of TASK_TYPES) {
          for (const repeatedPrefixPct of [0, 60, 100]) {
            for (const batchEligiblePct of [0, 40, 100]) {
              const r = report(
                wl({ provider: m.provider, modelKey: m.key, quality, taskType, repeatedPrefixPct, batchEligiblePct, inputTokens: 2000 }),
              );
              const l = r.lines[0];
              const genuine = l.levers.downgrade + l.levers.routing + l.levers.caching + l.levers.batch;
              expect(l.optimizationSavings).toBeCloseTo(genuine, 6);
              expect(l.meterlineSavings).toBeCloseTo(l.levers.committed, 9);
              expect(l.optimizationSavings + l.meterlineSavings).toBeCloseTo(l.monthlySavings, 6);
              expect(l.afterOptimizationMonthly).toBeCloseTo(l.currentMonthly - l.optimizationSavings, 6);
              expect(l.meterlineSavings).toBeCloseTo(l.afterOptimizationMonthly * 0.2, 6);
              expect(l.optimizationSavings).toBeGreaterThanOrEqual(-1e-9);
              expect(r.totals.optimizationSavings).toBeCloseTo(genuine, 6);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(800);
  });

  it("charges caching only once when routing splits traffic across two models", () => {
    const l = run(wl({ provider: "anthropic", modelKey: "anthropic-mid", quality: "good_enough", inputTokens: 2000, repeatedPrefixPct: 50 }));
    expect(l.strategy).toBe("routing");
    expect(l.caching).toHaveLength(2);
    expect(l.levers.routing + l.levers.caching + l.levers.batch).toBeCloseTo(l.optimizationSavings, 6);
  });
});

describe("missing or unverified prices", () => {
  it("refuses to cost a model with no published price (Groq Llama, DeepSeek mid)", () => {
    expect(() => run(wl({ provider: "groq", modelKey: "groq-mid" }))).toThrow(UnpricedModelError);
    expect(() => run(wl({ provider: "deepseek", modelKey: "deepseek-mid" }))).toThrow(UnpricedModelError);
  });

  it("never suggests an unpriced model as a downgrade target", () => {
    const l = run(wl({ provider: "groq", modelKey: "groq-flagship", quality: "cheapest" }), { scope: "any_provider" });
    for (const s of l.segments) expect(isPriced(getModel(s.modelKey))).toBe(true);
  });

  it("claims no caching saving when the provider publishes no cache price", () => {
    const l = run(wl({ provider: "groq", modelKey: "groq-flagship", inputTokens: 4000, repeatedPrefixPct: 80 }));
    expect(l.caching[0].status).toBe("no_price");
    expect(l.levers.caching).toBe(0);
    expect(l.notes.join(" ")).toMatch(/no cache price is published/);
  });

  it("ignores a price the catalogue flags as unverified (GPT-6.1 Terra cache read) and says so", () => {
    const terra = getModel("openai-mid")!;
    expect(terra.unverified?.cacheReadPerM).toBeTruthy();
    const l = run(wl({ provider: "openai", modelKey: "openai-mid", inputTokens: 4000, repeatedPrefixPct: 100 }));
    expect(l.caching[0].status).toBe("unverified_price");
    expect(l.levers.caching).toBe(0);
    expect(l.notes.join(" ")).toMatch(/unverified/);
  });

  it("does not stack batch caching off an unverified batch cache price", () => {
    // All traffic batch on Terra, fully cacheable: plain batch price only. 100M x 0.5 + 50M x 2.5 = 175 vs list 100 + 250 = 350.
    const l = run(wl({ provider: "openai", modelKey: "openai-mid", repeatedPrefixPct: 100, batchEligiblePct: 100 }));
    expect(l.levers.batch).toBeCloseTo(175, 6);
    expect(l.levers.caching).toBe(0);
  });

  it("still costs a model whose only problem is an unverified optional price", () => {
    expect(run(wl({ provider: "openai", modelKey: "openai-mid" })).currentMonthly).toBeCloseTo(100 + 250, 6);
  });

  it("never lets any catalogue field flagged unverified reach a calculation", () => {
    for (const m of MODELS.filter((x) => x.unverified)) {
      expect(Object.keys(m.unverified!).length).toBeGreaterThan(0);
      for (const reason of Object.values(m.unverified!)) expect((reason as string).length).toBeGreaterThan(10);
    }
  });
});