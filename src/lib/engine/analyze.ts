import { MODELS, getModel, isPriced, type CatalogModel, type ModelPricing } from "@/lib/catalog";
import { cacheTerms, type CacheTerms, type CachingAssessment } from "./caching";
import { formatMoney, formatPct } from "./format";
import type { Workload } from "@/lib/workload/types";
import {
  BAND_THRESHOLDS,
  DEFAULT_OPTIONS,
  EFFICIENT_BELOW_PCT,
  MIN_TIER,
  TIER_RANK,
  describeAssumptions,
} from "./config";
import { batchAvailable, listCost, segmentCost } from "./pricing";
import {
  GENUINE_LEVERS,
  LEVER_ORDER,
  type AlternativeStrategy,
  type EngineOptions,
  type LeverId,
  type LineReport,
  type PlanOption,
  type Report,
  type RoutingDetail,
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

const OPTIONAL_FIELDS = [
  "cacheReadPerM",
  "cacheWritePerM",
  "batchInputPerM",
  "batchOutputPerM",
  "batchCacheReadPerM",
] as const;

/**
 * A model's prices as the engine may use them: any optional field the
 * catalogue flags as unverified is treated as unavailable (null).
 */
function pricingOf(key: string): ModelPricing {
  const model = getModel(key);
  if (!model?.pricing) throw new UnpricedModelError(key);
  const p: ModelPricing = { ...model.pricing };
  for (const f of OPTIONAL_FIELDS) if (model.unverified?.[f]) p[f] = null;
  return p;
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

interface Stage {
  stages: Stages;
  /** Cache decision per segment, same order as plan.segments. */
  terms: CacheTerms[];
}

function termsFor(seg: Segment, w: Workload, o: EngineOptions): CacheTerms {
  return cacheTerms({
    model: getModel(seg.modelKey)!,
    pricing: pricingOf(seg.modelKey),
    inputTokens: w.inputTokens,
    prefixPct: w.repeatedPrefixPct,
    requests: w.monthlyRequests * seg.share,
    batchFrac: w.batchEligiblePct / 100,
    baseHitRate: o.cacheHitRate,
  });
}

/** Cost of a plan after each lever, applied cumulatively in the fixed order. */
function evaluate(plan: Plan, w: Workload, o: EngineOptions): Stage {
  const terms = plan.segments.map((s) => termsFor(s, w, o));
  const total = (cache: boolean, batch: boolean) =>
    plan.segments.reduce(
      (sum, s, idx) =>
        sum +
        segmentCost(
          pricingOf(s.modelKey),
          w.monthlyRequests * s.share,
          w.inputTokens,
          w.outputTokens,
          {
            prefixFrac: w.repeatedPrefixPct / 100,
            batchFrac: w.batchEligiblePct / 100,
            hitRate: terms[idx].hitRate,
            batchHitRate: terms[idx].batchHitRate,
            cache: cache && terms[idx].usable,
            batch,
          },
        ),
      plan.overhead,
    );
  const s1 = total(false, false);
  const s2 = total(true, false);
  const s3 = total(true, true);
  return { stages: { s1, s2, s3, s4: s3 * (1 - o.committedDiscount) }, terms };
}

interface Evaluated {
  plan: Plan;
  stages: Stages;
  terms: CacheTerms[];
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
      if (evaluate(plan, w, o).stages.s1 < currentMonthly - EPS) plans.push(plan);
    }
  }

  // --- Pick the plan with the lowest final cost ----------------------------
  const evaluated: Evaluated[] = plans.map((plan) => ({ plan, ...evaluate(plan, w, o) }));
  let best = evaluated[0]; // "none" wins ties, so we never recommend a pointless change
  for (const e of evaluated) if (e.stages.s4 < best.stages.s4 - EPS) best = e;

  const { plan, stages, terms } = best;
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

  // --- Caching decision per model in the chosen plan ------------------------
  const caching: CachingAssessment[] = plan.segments.map((seg, idx) => {
    const t = terms[idx];
    const model = getModel(seg.modelKey)!;
    let status = t.status;
    let detail = t.detail;
    if (t.usable) {
      const p = pricingOf(seg.modelKey);
      const reqs = w.monthlyRequests * seg.share;
      const common = {
        prefixFrac: w.repeatedPrefixPct / 100,
        batchFrac: w.batchEligiblePct / 100,
        hitRate: t.hitRate,
        batchHitRate: t.batchHitRate,
        batch: false,
      };
      const off = segmentCost(p, reqs, w.inputTokens, w.outputTokens, { ...common, cache: false });
      const on = segmentCost(p, reqs, w.inputTokens, w.outputTokens, { ...common, cache: true });
      if (on >= off - EPS) {
        status = "not_cheaper";
        detail = `${model.displayName}: at an estimated ${(t.hitRate * 100).toFixed(1)}% hit rate caching would not cost less than plain input, so no caching saving is claimed.`;
      }
    }
    return { modelKey: seg.modelKey, modelName: model.displayName, status, hitRate: status === "applied" ? t.hitRate : 0, detail };
  });

  // --- Routing assumptions and sensitivity ----------------------------------
  let routing: RoutingDetail | null = null;
  if (plan.kind === "routing") {
    const cheap = plan.segments[0];
    const lower = Math.max(0, o.routingEasyShare - 0.2);
    const lowerPlan: Plan = {
      ...plan,
      segments: [
        { modelKey: cheap.modelKey, share: lower },
        { modelKey: plan.segments[1].modelKey, share: 1 - lower },
      ],
    };
    routing = {
      cheapModelKey: cheap.modelKey,
      easyShare: o.routingEasyShare,
      overhead: plan.overhead,
      strategySaving,
      lowerEasyShare: lower,
      strategySavingAtLowerShare: currentMonthly - evaluate(lowerPlan, w, o).stages.s1,
    };
  }

  // --- Genuine optimization vs Meterline's discount --------------------------
  const afterOptimizationMonthly = stages.s3;
  const optimizationSavings = currentMonthly - afterOptimizationMonthly;
  const meterlineSavings = levers.committed;
  const monthlySavings = currentMonthly - stages.s4;
  const share = (n: number) => (currentMonthly > 0 ? (n / currentMonthly) * 100 : 0);
  const optimizationSavingsPct = share(optimizationSavings);

  const line: LineReport = {
    workloadId: w.id,
    currentModelKey: current.key,
    monthlyInputTokens: w.monthlyRequests * w.inputTokens,
    monthlyOutputTokens: w.monthlyRequests * w.outputTokens,
    currentMonthly,
    strategy: plan.kind,
    segments: plan.segments,
    levers,
    optimizedMonthly: stages.s4,
    monthlySavings,
    savingsPct: share(monthlySavings),
    afterOptimizationMonthly,
    optimizationSavings,
    optimizationSavingsPct,
    meterlineSavings,
    efficient: optimizationSavingsPct < EFFICIENT_BELOW_PCT,
    explanation: "",
    caching,
    routing,
    alternative,
    options,
    notes: buildNotes(w, current, plan, belowRequirement, o, caching, routing),
  };
  line.explanation = explain(line, plan, o);
  return line;
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** One sentence, built only from numbers the engine already computed. */
function explain(line: LineReport, plan: Plan, o: EngineOptions): string {
  const disc = Math.round(o.committedDiscount * 100);
  const m = formatMoney;
  const parts: string[] = [];
  if (line.levers.downgrade > 0) {
    parts.push(`switching to ${getModel(plan.segments[0].modelKey)!.displayName} saves ${m(line.levers.downgrade)}`);
  }
  if (line.levers.routing > 0) {
    const cheap = plan.segments[0];
    parts.push(
      `routing ${Math.round(cheap.share * 100)}% of requests to ${getModel(cheap.modelKey)!.displayName} saves ${m(line.levers.routing)}`,
    );
  }
  if (line.levers.caching > 0) parts.push(`prompt caching saves ${m(line.levers.caching)}`);
  if (line.levers.batch > 0) parts.push(`batch pricing saves ${m(line.levers.batch)}`);

  const hasMeterline = o.committedDiscount > 0;

  if (parts.length === 0) {
    const base =
      "No cheaper suitable model, cache or batch saving applies at the published prices and your settings, so the changes you control save $0 per month";
    return hasMeterline
      ? `${base}; Meterline's ${disc}% committed-capacity discount would take ${m(line.meterlineSavings)} off the ${m(line.afterOptimizationMonthly)} you would still pay.`
      : `${base}.`;
  }
  const head = `${parts[0].charAt(0).toUpperCase()}${joinList(parts).slice(1)}, ${m(line.optimizationSavings)} a month (${formatPct(line.optimizationSavingsPct)} of your ${m(line.currentMonthly)} spend) from changes you control`;
  return hasMeterline
    ? `${head}; Meterline's ${disc}% committed-capacity discount takes a further ${m(line.meterlineSavings)} off, ${m(line.monthlySavings)} in all.`
    : `${head}.`;
}

function buildNotes(
  w: Workload,
  current: CatalogModel,
  plan: Plan,
  belowRequirement: boolean,
  o: EngineOptions,
  caching: CachingAssessment[],
  routing: RoutingDetail | null,
): string[] {
  const notes: string[] = [];
  if (w.quality === "frontier") {
    notes.push(
      o.scope === "any_provider"
        ? "You need frontier quality, so only other flagship-tier models were considered, and smart routing was not."
        : "You need frontier quality, so model downgrade and smart routing were not considered.",
    );
  } else if (belowRequirement) {
    notes.push(
      `${current.displayName} is below the tier your quality requirement implies, so no cheaper model was suggested.`,
    );
  }
  if (plan.kind === "routing" && routing) {
    const hard = 100 - pct(o.routingEasyShare);
    const atLower =
      routing.strategySavingAtLowerShare > EPS
        ? `only ${formatMoney(routing.strategySavingAtLowerShare)}`
        : "nothing";
    notes.push(
      `Routing assumes a ${pct(o.routingEasyShare)}/${hard} easy/hard split. That is a planning assumption, not a measurement or benchmark, and it includes ${formatMoney(routing.overhead)} for reading every request to route it. At ${pct(routing.lowerEasyShare)}% easy the routing would save ${atLower} instead of ${formatMoney(routing.strategySaving)}. Measure your real split before relying on this.`,
    );
  }

  for (const c of caching) {
    if (c.status === "applied") {
      if (c.hitRate < o.cacheHitRate - 0.001) {
        notes.push(
          `${c.modelName}: caching is assumed to hit only ${(c.hitRate * 100).toFixed(1)}% of the time, below the ${Math.round(o.cacheHitRate * 100)}% ceiling, because the cache lifetime is short relative to your request rate.`,
        );
      }
    } else if (c.status !== "not_requested") {
      notes.push(c.detail);
    }
  }

  const used = [...new Set(plan.segments.map((s) => s.modelKey))].map((k) => getModel(k)!);
  for (const m of used) {
    const p = pricingOf(m.key);
    for (const [field, reason] of Object.entries(m.unverified ?? {})) {
      if (field !== "cacheReadPerM") {
        notes.push(`${m.displayName}: ${field} is unverified (${reason}), so it is not used and no saving is claimed from it.`);
      }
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

/** Banded on genuine optimization savings only, never on Meterline's discount. */
function bandFor(optimizationSavings: number): SavingsBand {
  if (optimizationSavings >= BAND_THRESHOLDS.high) return "high";
  if (optimizationSavings < BAND_THRESHOLDS.low) return "low";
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
  let afterOptimizationMonthly = 0;
  for (const line of lines) {
    currentMonthly += line.currentMonthly;
    optimizedMonthly += line.optimizedMonthly;
    afterOptimizationMonthly += line.afterOptimizationMonthly;
    for (const l of LEVER_ORDER) byLever[l] += line.levers[l];
  }
  const monthlySavings = currentMonthly - optimizedMonthly;
  const optimizationSavings = GENUINE_LEVERS.reduce((t, l) => t + byLever[l], 0);
  const share = (n: number) => (currentMonthly > 0 ? (n / currentMonthly) * 100 : 0);

  return {
    lines,
    options: o,
    assumptions: describeAssumptions(o),
    totals: {
      currentMonthly,
      optimizedMonthly,
      monthlySavings,
      annualSavings: monthlySavings * 12,
      afterOptimizationMonthly,
      optimizationSavings,
      optimizationSavingsPct: share(optimizationSavings),
      meterlineSavings: byLever.committed,
      efficient: share(optimizationSavings) < EFFICIENT_BELOW_PCT,
      savingsPct: share(monthlySavings),
      byLever,
      band: bandFor(optimizationSavings),
    },
  };
}