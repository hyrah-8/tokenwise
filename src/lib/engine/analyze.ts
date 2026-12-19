import { MODELS, getModel, isPriced, type CatalogModel, type ModelPricing } from "@/lib/catalog";
import type { Workload } from "@/lib/workload/types";
import {
  BAND_THRESHOLDS,
  DEFAULT_OPTIONS,
  MIN_TIER,
  TIER_RANK,
  describeAssumptions,
} from "./config";
import { batchAvailable, listCost, segmentCost } from "./pricing";
import {
  LEVER_ORDER,
  type AlternativeStrategy,
  type EngineOptions,
  type LeverId,
  type LineReport,
  type PlanOption,
  type Report,
  type SavingsBand,
  type Segment,
  type StrategyKind,
} from "./types";

const EPS = 1e-9;

/** Thrown for a model with no published price. Form validation prevents this. */
export class UnpricedModelError extends Error {
  constructor(public readonly modelKey: string) {
    super(`No official pricing is available for model "${modelKey}", so it cannot be costed.`);
    this.name = "UnpricedModelError";
  }
}

function pricingOf(key: string): ModelPricing {
  const pricing = getModel(key)?.pricing;
  if (!pricing) throw new UnpricedModelError(key);
  return pricing;
}

interface Plan {
  kind: StrategyKind;
  label: string;
  segments: Segment[];
  /** Cost of reading each request to route it. Zero unless routing. */
  overhead: number;
}

interface Stages {
  /** After the model strategy (list prices). */
  s1: number;
  /** After prompt caching. */
  s2: number;
  /** After batch pricing. */
  s3: number;
  /** After the committed-capacity discount. This is the optimized cost. */
  s4: number;
}

/** Cost of a plan after each lever, applied cumulatively in the fixed order. */
function evaluate(plan: Plan, w: Workload, o: EngineOptions): Stages {
  const base = {
    prefixFrac: w.repeatedPrefixPct / 100,
    batchFrac: w.batchEligiblePct / 100,
    hitRate: o.cacheHitRate,
  };
  const total = (cache: boolean, batch: boolean) =>
    plan.segments.reduce(
      (sum, s) =>
        sum +
        segmentCost(
          pricingOf(s.modelKey),
          w.monthlyRequests * s.share,
          w.inputTokens,
          w.outputTokens,
          { ...base, cache, batch },
        ),
      plan.overhead,
    );
  const s1 = total(false, false);
  const s2 = total(true, false);
  const s3 = total(true, true);
  return { s1, s2, s3, s4: s3 * (1 - o.committedDiscount) };
}

interface Evaluated {
  plan: Plan;
  stages: Stages;
}

function modelsInScope(current: CatalogModel, o: EngineOptions): CatalogModel[] {
  return MODELS.filter(
    (m) =>
      m.key !== current.key &&
      isPriced(m) &&
      (o.scope === "any_provider" || m.provider === current.provider),
  );
}

const pct = (share: number) => Math.round(share * 100);

function analyzeLine(w: Workload, o: EngineOptions): LineReport {
  const current = getModel(w.modelKey);
  if (!current?.pricing) throw new UnpricedModelError(w.modelKey);

  const currentMonthly = listCost(current.pricing, w.monthlyRequests, w.inputTokens, w.outputTokens);
  const minTier = MIN_TIER[w.quality][w.taskType];
  const belowRequirement = TIER_RANK[current.tier] < TIER_RANK[minTier];

  // --- Build every viable plan -------------------------------------------
  const plans: Plan[] = [
    {
      kind: "none",
      label: `Stay on ${current.displayName}`,
      segments: [{ modelKey: current.key, share: 1 }],
      overhead: 0,
    },
  ];

  const others = modelsInScope(current, o);

  // 1. Model downgrade: ONE cheaper model that still meets the quality tier.
  for (const m of others) {
    if (TIER_RANK[m.tier] < TIER_RANK[minTier]) continue;
    const cost = listCost(m.pricing!, w.monthlyRequests, w.inputTokens, w.outputTokens);
    if (cost >= currentMonthly - EPS) continue;
    plans.push({
      kind: "downgrade",
      label: `Switch to ${m.displayName}`,
      segments: [{ modelKey: m.key, share: 1 }],
      overhead: 0,
    });
  }

  // 2. Smart routing: an ALTERNATIVE to downgrading. Not allowed for "must stay frontier".
  if (w.quality !== "frontier") {
    for (const m of others) {
      const cost = listCost(m.pricing!, w.monthlyRequests, w.inputTokens, w.outputTokens);
      if (cost >= currentMonthly - EPS) continue;
      const easy = o.routingEasyShare;
      const plan: Plan = {
        kind: "routing",
        label: `Route ${pct(easy)}% to ${m.displayName}, keep ${100 - pct(easy)}% on ${current.displayName}`,
        segments: [
          { modelKey: m.key, share: easy },
          { modelKey: current.key, share: 1 - easy },
        ],
        overhead: (w.monthlyRequests * w.inputTokens * m.pricing!.inputPerM) / 1_000_000,
      };
      // Only viable if routing really lowers list cost after the routing overhead.
      if (evaluate(plan, w, o).s1 < currentMonthly - EPS) plans.push(plan);
    }
  }

  // --- Pick the plan with the lowest final cost ----------------------------
  const evaluated: Evaluated[] = plans.map((plan) => ({ plan, stages: evaluate(plan, w, o) }));
  let best = evaluated[0]; // "none" wins ties, so we never recommend a pointless change
  for (const e of evaluated) if (e.stages.s4 < best.stages.s4 - EPS) best = e;

  const { plan, stages } = best;
  const strategySaving = currentMonthly - stages.s1;

  const levers: Record<LeverId, number> = {
    downgrade: plan.kind === "downgrade" ? strategySaving : 0,
    routing: plan.kind === "routing" ? strategySaving : 0,
    caching: stages.s1 - stages.s2,
    batch: stages.s2 - stages.s3,
    committed: stages.s3 - stages.s4,
  };

  // --- The strategy we did not apply (mutually exclusive) ------------------
  let alternative: AlternativeStrategy | null = null;
  if (plan.kind !== "none") {
    const otherKind = plan.kind === "downgrade" ? "routing" : "downgrade";
    const rival = evaluated
      .filter((e) => e.plan.kind === otherKind)
      .sort((a, b) => a.stages.s4 - b.stages.s4)[0];
    if (rival) {
      alternative = {
        kind: otherKind,
        label: rival.plan.label,
        strategySaving: currentMonthly - rival.stages.s1,
        totalSavings: currentMonthly - rival.stages.s4,
      };
    }
  }

  const options: PlanOption[] = [...evaluated]
    .sort((a, b) => a.stages.s4 - b.stages.s4)
    .slice(0, 3)
    .map((e) => ({
      kind: e.plan.kind,
      label: e.plan.label,
      segments: e.plan.segments,
      optimizedMonthly: e.stages.s4,
      monthlySavings: currentMonthly - e.stages.s4,
    }));

  return {
    workloadId: w.id,
    currentModelKey: current.key,
    monthlyInputTokens: w.monthlyRequests * w.inputTokens,
    monthlyOutputTokens: w.monthlyRequests * w.outputTokens,
    currentMonthly,
    strategy: plan.kind,
    segments: plan.segments,
    levers,
    optimizedMonthly: stages.s4,
    monthlySavings: currentMonthly - stages.s4,
    alternative,
    options,
    notes: buildNotes(w, current, plan, belowRequirement, o),
  };
}

function buildNotes(
  w: Workload,
  current: CatalogModel,
  plan: Plan,
  belowRequirement: boolean,
  o: EngineOptions,
): string[] {
  const notes: string[] = [];
  if (w.quality === "frontier") {
    notes.push("You need frontier quality, so model downgrade and smart routing were not considered.");
  } else if (belowRequirement) {
    notes.push(
      `${current.displayName} is below the tier your quality requirement implies, so no cheaper model was suggested.`,
    );
  }
  if (plan.kind === "routing") {
    notes.push(
      `Routing assumes a ${pct(o.routingEasyShare)}/${100 - pct(o.routingEasyShare)} easy/hard split. Measure your real split before relying on this.`,
    );
  }

  const used = [...new Set(plan.segments.map((s) => s.modelKey))].map((k) => getModel(k)!);
  for (const m of used) {
    const p = m.pricing!;
    if (w.repeatedPrefixPct > 0 && p.cacheReadPerM === null) {
      notes.push(`${m.displayName}: no cache price is published, so no caching saving is claimed.`);
    }
    if (w.batchEligiblePct > 0 && !batchAvailable(p)) {
      notes.push(`${m.displayName}: no batch price is published, so no batch saving is claimed.`);
    }
    if (
      w.batchEligiblePct > 0 &&
      w.repeatedPrefixPct > 0 &&
      batchAvailable(p) &&
      p.cacheReadPerM !== null &&
      p.batchCacheReadPerM === null
    ) {
      notes.push(
        `${m.displayName}: no batch cache price is published, so batch and caching are not stacked on batch traffic.`,
      );
    }
  }
  return notes;
}

function bandFor(monthlySavings: number): SavingsBand {
  if (monthlySavings >= BAND_THRESHOLDS.high) return "high";
  if (monthlySavings < BAND_THRESHOLDS.low) return "low";
  return "medium";
}

/**
 * The deterministic cost engine. Pure: same input, same output, no network,
 * no LLM. Throws UnpricedModelError for a model with no published price.
 */
export function analyzeWorkloads(
  workloads: Workload[],
  options: Partial<EngineOptions> = {},
): Report {
  const o: EngineOptions = { ...DEFAULT_OPTIONS, ...options };
  const lines = workloads.map((w) => analyzeLine(w, o));

  const byLever = Object.fromEntries(LEVER_ORDER.map((l) => [l, 0])) as Record<LeverId, number>;
  let currentMonthly = 0;
  let optimizedMonthly = 0;
  for (const line of lines) {
    currentMonthly += line.currentMonthly;
    optimizedMonthly += line.optimizedMonthly;
    for (const l of LEVER_ORDER) byLever[l] += line.levers[l];
  }
  const monthlySavings = currentMonthly - optimizedMonthly;

  return {
    lines,
    options: o,
    assumptions: describeAssumptions(o),
    totals: {
      currentMonthly,
      optimizedMonthly,
      monthlySavings,
      annualSavings: monthlySavings * 12,
      savingsPct: currentMonthly > 0 ? (monthlySavings / currentMonthly) * 100 : 0,
      byLever,
      band: bandFor(monthlySavings),
    },
  };
}