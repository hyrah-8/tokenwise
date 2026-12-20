/**
 * PROMPT-CACHE RULES, per catalogue model. Separate from prices because they
 * decide whether a cache saving can be claimed at all.
 *
 * Same rule as the price catalogue: every number comes from the provider's
 * official page. If the page does not state a value for a model it is `null`
 * ("unverified"), and the engine then refuses to claim a caching saving for
 * that model instead of guessing. Checked 2026-12-19.
 */
export interface CacheRules {
  /** Smallest cacheable prefix in tokens for this model, or null if not stated. */
  minPrefixTokens: number | null;
  /** Cache lifetime in minutes after the last use, or null if not stated. */
  ttlMinutes: number | null;
  sourceUrl: string;
  checkedOn: string;
  notes: string[];
}

const CHECKED = "2026-12-19";

const ANTHROPIC = "https://platform.claude.com/docs/en/build-with-claude/prompt-caching";
const OPENAI = "https://developers.openai.com/api/docs/guides/prompt-caching";
const GOOGLE = "https://ai.google.dev/gemini-api/docs/caching";
const DEEPSEEK = "https://api-docs.deepseek.com/guides/kv_cache";
const MISTRAL = "https://docs.mistral.ai/inference/conversations/advanced/prompt-caching";

const anthropic: CacheRules = {
  minPrefixTokens: 512,
  ttlMinutes: 5,
  sourceUrl: ANTHROPIC,
  checkedOn: CHECKED,
  notes: [
    "Minimum cacheable length is 512 tokens for Fable 5.2, Sonnet 5.5 and Haiku 5.5.",
    "Default lifetime is 5 minutes, refreshed at no cost each time the entry is read. A 1-hour option exists at a higher write price and is not modelled.",
  ],
};

const openai: CacheRules = {
  minPrefixTokens: 1024,
  ttlMinutes: 30,
  sourceUrl: OPENAI,
  checkedOn: CHECKED,
  notes: [
    "Minimum cacheable prompt length is 1,024 tokens for GPT-5.6 and later.",
    "Default minimum lifetime is 30 minutes. A 12-hour option exists at 2.5x the input rate and is not modelled.",
  ],
};

export const CACHE_RULES: Readonly<Record<string, CacheRules>> = {
  "anthropic-flagship": anthropic,
  "anthropic-mid": anthropic,
  "anthropic-small": anthropic,
  "openai-flagship": openai,
  "openai-mid": openai,
  "openai-small": openai,

  // Gemini 2.5 Flash is listed (implicit caching minimum 2,048 tokens), but the
  // page states no cache lifetime, so the saving cannot be sized honestly.
  "google-mid": {
    minPrefixTokens: 2048,
    ttlMinutes: null,
    sourceUrl: GOOGLE,
    checkedOn: CHECKED,
    notes: ["Implicit-cache minimum is 2,048 tokens. No cache lifetime is stated for implicit caching."],
  },
  // Gemini 3.5 Flash and 2.5 Flash-Lite are not in the page's per-model table.
  "google-flagship": {
    minPrefixTokens: null,
    ttlMinutes: null,
    sourceUrl: GOOGLE,
    checkedOn: CHECKED,
    notes: ["This model is not in the implicit-caching minimum-token table, and no lifetime is stated."],
  },
  "google-small": {
    minPrefixTokens: null,
    ttlMinutes: null,
    sourceUrl: GOOGLE,
    checkedOn: CHECKED,
    notes: ["This model is not in the implicit-caching minimum-token table, and no lifetime is stated."],
  },

  // Mistral states 64-token cache blocks but no lifetime and no per-model support list.
  "mistral-flagship": {
    minPrefixTokens: 64,
    ttlMinutes: null,
    sourceUrl: MISTRAL,
    checkedOn: CHECKED,
    notes: ["Prompts under 64 tokens get no cache hits. No lifetime or per-model support list is stated."],
  },
  "mistral-mid": {
    minPrefixTokens: 64,
    ttlMinutes: null,
    sourceUrl: MISTRAL,
    checkedOn: CHECKED,
    notes: ["Prompts under 64 tokens get no cache hits. No lifetime or per-model support list is stated."],
  },
  "mistral-small": {
    minPrefixTokens: 64,
    ttlMinutes: null,
    sourceUrl: MISTRAL,
    checkedOn: CHECKED,
    notes: ["Prompts under 64 tokens get no cache hits. No lifetime or per-model support list is stated."],
  },

  // DeepSeek: best-effort, no minimum and no numeric lifetime stated.
  "deepseek-flagship": {
    minPrefixTokens: null,
    ttlMinutes: null,
    sourceUrl: DEEPSEEK,
    checkedOn: CHECKED,
    notes: ['Caching is "best-effort" with no guaranteed hit rate; unused entries are cleared "within a few hours to a few days". No minimum or numeric lifetime is stated.'],
  },
  "deepseek-small": {
    minPrefixTokens: null,
    ttlMinutes: null,
    sourceUrl: DEEPSEEK,
    checkedOn: CHECKED,
    notes: ['Caching is "best-effort" with no guaranteed hit rate; unused entries are cleared "within a few hours to a few days". No minimum or numeric lifetime is stated.'],
  },
};

export function cacheRulesFor(modelKey: string): CacheRules | null {
  return CACHE_RULES[modelKey] ?? null;
}