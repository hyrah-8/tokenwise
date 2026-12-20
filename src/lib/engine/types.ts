import type { CachingAssessment } from "./caching";

/** The five savings levers, in the exact order they are applied. */
export const LEVER_ORDER = [
  "downgrade",
  "routing",
  "caching",
  "batch",
  "committed",
] as const;
export type LeverId = (typeof LEVER_ORDER)[number];

/** The four levers a customer controls. Committed capacity is Meterline's own discount. */
export const GENUINE_LEVERS = ["downgrade", "routing", "caching", "batch"] as const satisfies readonly LeverId[];

export const LEVER_LABEL: Record<LeverId, string> = {
  downgrade: "Model downgrade",
  routing: "Smart routing",
  caching: "Prompt caching",
  batch: "Batch pricing",
  committed: "Committed capacity (Meterline)",
};

/** "downgrade" and "routing" are mutually exclusive: at most one is applied. */
export type StrategyKind = "none" | "downgrade" | "routing";

export interface EngineOptions {
  /**
   * same_provider: only compare models from the provider the user already uses.
   * any_provider:  also consider other providers' models. Tier equivalence
   *                across vendors is an assumption, so this is opt-in.
   */
  scope: "same_provider" | "any_provider";
  /** Share of requests (0-1) the router sends to the cheaper model. */
  routingEasyShare: number;
  /**
   * Ceiling for the share of the repeated prefix (0-1) served from cache when
   * the cache is always warm. The engine lowers it per model for the provider's
   * cache lifetime and the workload's request rate. The rest is a cache write.
   */
  cacheHitRate: number;
  /** Meterline's flat committed-capacity discount (0-1), applied last. */
  committedDiscount: number;
}

export interface Segment {
  modelKey: string;
  /** Share of the workload's requests (0-1) served by this model. */
  share: number;
}

/** How the routing split was assumed, and how fragile the saving is. */
export interface RoutingDetail {
  cheapModelKey: string;
  /** Share of requests assumed easy enough for the cheaper model (0-1). */
  easyShare: number;
  /** Cost of reading every request once to route it, at the cheaper model's input price. */
  overhead: number;
  /** Saving from routing alone, at the assumed split. */
  strategySaving: number;
  /** A less favourable split, for sensitivity. */
  lowerEasyShare: number;
  /** Saving from routing alone at that split. Zero or negative means routing would not pay. */
  strategySavingAtLowerShare: number;
}

export interface PlanOption {
  kind: StrategyKind;
  label: string;
  segments: Segment[];
  optimizedMonthly: number;
  monthlySavings: number;
}

export interface AlternativeStrategy {
  kind: Exclude<StrategyKind, "none">;
  label: string;
  /** What this strategy alone would have saved (before caching/batch/discount). */
  strategySaving: number;
  /** What the whole pipeline would save if this strategy had been chosen. */
  totalSavings: number;
}

export interface LineReport {
  workloadId: string;
  currentModelKey: string;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  /** Requests x tokens x list price on the current model. No discounts. */
  currentMonthly: number;
  strategy: StrategyKind;
  /** Where traffic goes after the model strategy. */
  segments: Segment[];
  /** Monthly saving attributed to each lever. Sequential, so they never overlap. */
  levers: Record<LeverId, number>;
  /** Cost after every lever including Meterline's committed discount. */
  optimizedMonthly: number;
  /** currentMonthly - optimizedMonthly. Includes Meterline's discount. */
  monthlySavings: number;
  /** monthlySavings as a share of currentMonthly, 0-100. */
  savingsPct: number;
  /** Cost after the levers the customer controls, before Meterline's discount. */
  afterOptimizationMonthly: number;
  /** Genuine savings: downgrade + routing + caching + batch. Excludes Meterline. */
  optimizationSavings: number;
  /** optimizationSavings as a share of currentMonthly, 0-100. */
  optimizationSavingsPct: number;
  /** Meterline's committed-capacity discount alone. */
  meterlineSavings: number;
  /** True when the genuine savings are below EFFICIENT_BELOW_PCT of spend. */
  efficient: boolean;
  /** One sentence built from the numbers above. */
  explanation: string;
  /** Per-model caching decision for the models in the chosen plan. */
  caching: CachingAssessment[];
  /** Set only when the chosen plan is routing. */
  routing: RoutingDetail | null;
  /** The mutually exclusive strategy that was NOT applied, if one was viable. */
  alternative: AlternativeStrategy | null;
  /** Up to three cheapest viable plans, best first. */
  options: PlanOption[];
  notes: string[];
}

export type SavingsBand = "high" | "medium" | "low";

export interface ReportTotals {
  currentMonthly: number;
  /** After every lever including Meterline's discount. */
  optimizedMonthly: number;
  /** Total savings including Meterline's discount. */
  monthlySavings: number;
  annualSavings: number;
  /** Cost after the levers the customer controls, before Meterline's discount. */
  afterOptimizationMonthly: number;
  /** Genuine savings only (downgrade + routing + caching + batch). */
  optimizationSavings: number;
  /** 0-100. */
  optimizationSavingsPct: number;
  /** Meterline's committed-capacity discount alone. */
  meterlineSavings: number;
  /** Genuine savings are below EFFICIENT_BELOW_PCT of spend. */
  efficient: boolean;
  /** 0-100. 0 when there is no current spend. */
  savingsPct: number;
  byLever: Record<LeverId, number>;
  /** Classified on genuine optimization savings only, never on Meterline's discount. */
  band: SavingsBand;
}

export interface Report {
  lines: LineReport[];
  totals: ReportTotals;
  options: EngineOptions;
  /** Plain-English statement of every assumption used, for display. */
  assumptions: string[];
}