import { MODELS, PROVIDERS } from "./models";
import type { CatalogModel, ProviderId, Tier } from "./types";

export { MODELS, PROVIDERS };
export * from "./types";
export { CACHE_RULES, cacheRulesFor, type CacheRules } from "./cache-rules";

const TIER_ORDER: Record<Tier, number> = { flagship: 0, mid: 1, small: 2 };

export const TIER_LABEL: Record<Tier, string> = {
  flagship: "Flagship",
  mid: "Mid-tier",
  small: "Smallest",
};

export function getModel(key: string): CatalogModel | undefined {
  return MODELS.find((m) => m.key === key);
}

export function modelsForProvider(provider: ProviderId): CatalogModel[] {
  return MODELS.filter((m) => m.provider === provider).sort(
    (a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier],
  );
}

/** A model can be costed only if its official pricing is published. */
export function isPriced(model: CatalogModel | undefined): boolean {
  return Boolean(model && model.pricing);
}

export function providerName(id: ProviderId): string {
  return PROVIDERS.find((p) => p.id === id)?.name ?? id;
}

/** The catalogue model for a provider + tier, if one exists. */
export function modelForTier(
  provider: ProviderId,
  tier: Tier,
): CatalogModel | undefined {
  return MODELS.find((m) => m.provider === provider && m.tier === tier);
}