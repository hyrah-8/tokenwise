export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const TIERS = ["flagship", "mid", "small"] as const;
export type Tier = (typeof TIERS)[number];

/**
 * USD per 1,000,000 tokens. `null` means the provider's official page does not
 * publish that price (or does not offer the feature). It never means "free" and
 * must never be replaced by a guess.
 */
export interface ModelPricing {
  inputPerM: number;
  outputPerM: number;
  /** Cached-input (cache read) price. */
  cacheReadPerM: number | null;
  /** Cache write price. null where the provider has no separate write charge. */
  cacheWritePerM: number | null;
  batchInputPerM: number | null;
  batchOutputPerM: number | null;
  /** Cache-read price when used inside a batch job. null if not published. */
  batchCacheReadPerM: number | null;
}

export interface CatalogModel {
  /** Stable internal key, unique across the catalogue. */
  key: string;
  provider: ProviderId;
  tier: Tier;
  displayName: string;
  /** Exact API model string, or null if the official pages do not state it. */
  apiModelId: string | null;
  /** null = pricing unavailable/unverified, so the model cannot be costed. */
  pricing: ModelPricing | null;
  /**
   * Optional price fields we hold a number for but could NOT verify (for
   * example two official pages disagree). The engine treats each listed field
   * as unavailable, claims no saving from it, and shows the reason.
   */
  unverified?: Partial<Record<keyof ModelPricing, string>>;
  sourceUrl: string;
  /** ISO date the source was last checked. */
  checkedOn: string;
  /** Caveats a reviewer should see (deprecations, unverified IDs, tiers...). */
  notes: string[];
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
}