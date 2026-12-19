/** The five savings levers, in the exact order they are applied. */
export const LEVER_ORDER = [
  "downgrade",
  "routing",
  "caching",
  "batch",
  "committed",
] as const;
export type LeverId = (typeof LEVER_ORDER)[number];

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
  /** Share of the repeated prefix (0-1) served from cache; the rest is a cache write. */
  cacheHitRate: number;
  /** Meterline's flat committed-capacity discount (0-1), applied last. */
  committedDiscount: number;
}

export interface Segment {
  modelKey: string;
  /** Share of the workload's requests (0-1) served by this model. */
  share: number;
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
  optimizedMonthly: number;
  monthlySavings: number;
  /** The mutually exclusive strategy that was NOT applied, if one was viable. */
  alternative: AlternativeStrategy | null;
  /** Up to three cheapest viable plans, best first. */
  options: PlanOption[];
  notes: string[];
}

export type SavingsBand = "high" | "medium" | "low";

export interface ReportTotals {
  currentMonthly: number;
  optimizedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  /** 0-100. 0 when there is no current spend. */
  savingsPct: number;
  byLever: Record<LeverId, number>;
  band: SavingsBand;
}

export interface Report {
  lines: LineReport[];
  totals: ReportTotals;
  options: EngineOptions;
  /** Plain-English statement of every assumption used, for display. */
  assumptions: string[];
}