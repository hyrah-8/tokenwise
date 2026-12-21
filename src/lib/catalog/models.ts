import type { CatalogModel, ProviderInfo } from "./types";

/**
 * MODEL CATALOGUE: the only place prices live. UI and (later) the cost engine
 * read from here. To update a price: edit it, update `checkedOn`, and keep
 * PRICING_SOURCES.md in sync.
 *
 * Rules: every number comes from the official page in `sourceUrl`. If a page
 * does not publish a value, it is `null` (unavailable), never a guess.
 */

export const PROVIDERS: readonly ProviderInfo[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "google", name: "Google Gemini" },
  { id: "mistral", name: "Mistral" },
  { id: "deepseek", name: "DeepSeek" },
  { id: "groq", name: "Groq (hosted open-weight)" },
];

const CHECKED = "2026-12-18";

const OPENAI_URL = "https://developers.openai.com/api/docs/pricing";
const ANTHROPIC_URL = "https://platform.claude.com/docs/en/about-claude/pricing";
const GOOGLE_URL = "https://ai.google.dev/gemini-api/docs/pricing";
const MISTRAL_URL = "https://docs.mistral.ai/inference/pricing";
const DEEPSEEK_URL = "https://api-docs.deepseek.com/quick_start/pricing";
const GROQ_URL = "https://console.groq.com/docs/models";

export const MODELS: readonly CatalogModel[] = [
  // ---------------- OpenAI ----------------
  {
    key: "openai-flagship",
    provider: "openai",
    tier: "flagship",
    displayName: "GPT-6.3 Astra",
    apiModelId: "gpt-6.3-astra",
    pricing: {
      inputPerM: 8,
      outputPerM: 40,
      cacheReadPerM: 0.4,
      // 1.25x input: the caching guide's default 30-minute write rate.
      cacheWritePerM: 10,
      batchInputPerM: 4,
      batchOutputPerM: 20,
      batchCacheReadPerM: 0.2,
    },
    sourceUrl: OPENAI_URL,
    checkedOn: CHECKED,
    notes: [
      "Standard short-context rates (up to 272K input tokens). Long-context rates are higher and not modelled.",
      "Cache write $10 is 1.25x input, the caching guide's default 30-minute write rate (checked 2026-12-19).",
    ],
  },
  {
    key: "openai-mid",
    provider: "openai",
    tier: "mid",
    displayName: "GPT-6.1 Terra",
    apiModelId: "gpt-6.1-terra",
    pricing: {
      inputPerM: 1,
      outputPerM: 5,
      cacheReadPerM: 0.05,
      cacheWritePerM: 1.25,
      batchInputPerM: 0.5,
      batchOutputPerM: 2.5,
      batchCacheReadPerM: 0.025,
    },
    sourceUrl: OPENAI_URL,
    checkedOn: CHECKED,
    unverified: {
      cacheReadPerM:
        "OpenAI's pricing page lists $0.10 but its prompt-caching guide gives 0.05x ($0.05) for GPT-6.1 Terra. The two official pages disagree.",
      batchCacheReadPerM:
        "It depends on the disputed cache-read price ($0.025 is half of $0.05, not of $0.10).",
    },
    notes: [
      "Standard short-context rates.",
      "UNVERIFIED: cache-read price conflicts between OpenAI's pricing page ($0.10) and caching guide (0.05x = $0.05). Not used until confirmed.",
      "Cache write $1.25 is 1.25x input, the caching guide's default 30-minute write rate.",
    ],
  },
  {
    key: "openai-small",
    provider: "openai",
    tier: "small",
    displayName: "GPT-6 Luna",
    apiModelId: "gpt-6-luna",
    pricing: {
      inputPerM: 0.1,
      outputPerM: 0.5,
      cacheReadPerM: 0.01,
      cacheWritePerM: 0.125,
      batchInputPerM: 0.05,
      batchOutputPerM: 0.25,
      batchCacheReadPerM: 0.005,
    },
    sourceUrl: OPENAI_URL,
    checkedOn: CHECKED,
    notes: ["Standard short-context rates."],
  },

  // ---------------- Anthropic ----------------
  {
    key: "anthropic-flagship",
    provider: "anthropic",
    tier: "flagship",
    displayName: "Claude Fable 5.2",
    apiModelId: "claude-fable-5-2",
    pricing: {
      inputPerM: 8,
      outputPerM: 40,
      cacheReadPerM: 0.2,
      cacheWritePerM: 10,
      batchInputPerM: 4,
      batchOutputPerM: 20,
      // Page states batch and caching discounts combine but gives no separate
      // batch cache-read figure, so it stays unavailable instead of derived.
      batchCacheReadPerM: null,
    },
    sourceUrl: ANTHROPIC_URL,
    checkedOn: CHECKED,
    notes: [
      "Cache write shown is the 5-minute rate ($10); the 1-hour rate is $16.",
      "Cache read $0.20/MTok re-checked 2026-12-19: the pricing page lists Fable 5.2 at 0.025x of input ($8 x 0.025), unlike the 0.1x of most models.",
      "Opus 5.5 ($4 in / $20 out) is also current but sits between flagship and mid, so it is not in the three-tier catalogue.",
    ],
  },
  {
    key: "anthropic-mid",
    provider: "anthropic",
    tier: "mid",
    displayName: "Claude Sonnet 5.5",
    apiModelId: "claude-sonnet-5-5",
    pricing: {
      inputPerM: 2,
      outputPerM: 10,
      cacheReadPerM: 0.1,
      cacheWritePerM: 2.5,
      batchInputPerM: 1,
      batchOutputPerM: 5,
      batchCacheReadPerM: null,
    },
    sourceUrl: ANTHROPIC_URL,
    checkedOn: CHECKED,
    notes: ["Cache write shown is the 5-minute rate; the 1-hour rate is $4."],
  },
  {
    key: "anthropic-small",
    provider: "anthropic",
    tier: "small",
    displayName: "Claude Haiku 5.5",
    apiModelId: "claude-haiku-5-5",
    pricing: {
      inputPerM: 0.1,
      outputPerM: 0.5,
      cacheReadPerM: 0.01,
      cacheWritePerM: 0.125,
      batchInputPerM: 0.05,
      batchOutputPerM: 0.25,
      batchCacheReadPerM: null,
    },
    sourceUrl: ANTHROPIC_URL,
    checkedOn: CHECKED,
    notes: [
      "Rates are for prompts up to 100,000 tokens. Longer prompts cost more ($0.50 in / $2.50 out) and are not modelled.",
      "Cache write shown is the 5-minute rate; the 1-hour rate is $0.20.",
    ],
  },

  // ---------------- Google Gemini ----------------
  {
    key: "google-flagship",
    provider: "google",
    tier: "flagship",
    displayName: "Gemini 3.5 Flash",
    apiModelId: "gemini-3.5-flash",
    pricing: {
      inputPerM: 1.5,
      outputPerM: 9,
      cacheReadPerM: 0.15,
      cacheWritePerM: null,
      batchInputPerM: 0.75,
      batchOutputPerM: 4.5,
      batchCacheReadPerM: 0.075,
    },
    sourceUrl: GOOGLE_URL,
    checkedOn: CHECKED,
    notes: [
      "Labelled 'our most intelligent model' on the pricing page; used as flagship because the Pro-class model is still a preview.",
      "Context-cache storage ($1.00 per 1M tokens per hour) is not modelled.",
    ],
  },
  {
    key: "google-mid",
    provider: "google",
    tier: "mid",
    displayName: "Gemini 2.5 Flash",
    apiModelId: "gemini-2.5-flash",
    pricing: {
      inputPerM: 0.3,
      outputPerM: 2.5,
      cacheReadPerM: 0.03,
      cacheWritePerM: null,
      batchInputPerM: 0.15,
      batchOutputPerM: 1.25,
      batchCacheReadPerM: 0.03,
    },
    sourceUrl: GOOGLE_URL,
    checkedOn: CHECKED,
    notes: [
      "Text/image/video input rate. Audio is priced higher and not modelled.",
      "Context-cache storage is not modelled.",
    ],
  },
  {
    key: "google-small",
    provider: "google",
    tier: "small",
    displayName: "Gemini 2.5 Flash-Lite",
    apiModelId: "gemini-2.5-flash-lite",
    pricing: {
      inputPerM: 0.1,
      outputPerM: 0.4,
      cacheReadPerM: 0.01,
      cacheWritePerM: null,
      batchInputPerM: 0.05,
      batchOutputPerM: 0.2,
      batchCacheReadPerM: 0.01,
    },
    sourceUrl: GOOGLE_URL,
    checkedOn: CHECKED,
    notes: [
      "Cheaper than Gemini 3.1 Flash-Lite ($0.25 / $1.50), so it is the smallest tier here.",
      "Context-cache storage is not modelled.",
    ],
  },

  // ---------------- Mistral ----------------
  {
    key: "mistral-flagship",
    provider: "mistral",
    tier: "flagship",
    displayName: "Mistral Large 4",
    apiModelId: null,
    pricing: {
      inputPerM: 0.7,
      outputPerM: 2.1,
      cacheReadPerM: 0.07,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: MISTRAL_URL,
    checkedOn: CHECKED,
    notes: [
      "The pricing page does not state the exact API model ID, so it is left unverified rather than guessed.",
      "No batch discount is published on the pricing page.",
    ],
  },
  {
    key: "mistral-mid",
    provider: "mistral",
    tier: "mid",
    displayName: "Mistral Small 4",
    apiModelId: "mistral-small-latest",
    pricing: {
      inputPerM: 0.15,
      outputPerM: 0.6,
      cacheReadPerM: 0.015,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: MISTRAL_URL,
    checkedOn: CHECKED,
    notes: [
      "Used as mid-tier because Mistral Medium 3.5 is marked deprecated in the models docs (retirement 2027-04-30).",
      "Pinned ID is mistral-small-2603.",
    ],
  },
  {
    key: "mistral-small",
    provider: "mistral",
    tier: "small",
    displayName: "Ministral 3 3B",
    apiModelId: "ministral-3b-latest",
    pricing: {
      inputPerM: 0.1,
      outputPerM: 0.1,
      cacheReadPerM: 0.01,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: MISTRAL_URL,
    checkedOn: CHECKED,
    notes: ["Pinned ID is ministral-3b-2512."],
  },

  // ---------------- DeepSeek ----------------
  {
    key: "deepseek-flagship",
    provider: "deepseek",
    tier: "flagship",
    displayName: "DeepSeek V4 Pro",
    apiModelId: "deepseek-v4-pro",
    pricing: {
      inputPerM: 1.32,
      outputPerM: 3.96,
      cacheReadPerM: 0.044,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: DEEPSEEK_URL,
    checkedOn: CHECKED,
    notes: [
      "Peak-hour rates (the conservative case). Off-peak is half: $0.66 in / $1.98 out / $0.022 cache hit. Peak is 01:00-04:00 and 06:00-10:00 UTC on weekdays.",
      "No batch API is published on the pricing page.",
    ],
  },
  {
    key: "deepseek-mid",
    provider: "deepseek",
    tier: "mid",
    displayName: "No mid-tier model offered",
    apiModelId: null,
    pricing: null,
    sourceUrl: DEEPSEEK_URL,
    checkedOn: CHECKED,
    notes: [
      "DeepSeek's pricing page lists only two models, so a mid tier does not exist and is not invented.",
    ],
  },
  {
    key: "deepseek-small",
    provider: "deepseek",
    tier: "small",
    displayName: "DeepSeek V4.1 Flash-1214",
    apiModelId: "deepseek-flash",
    pricing: {
      inputPerM: 0.3,
      outputPerM: 1.2,
      cacheReadPerM: 0.006,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: DEEPSEEK_URL,
    checkedOn: CHECKED,
    notes: [
      "Peak-hour rates. Off-peak is half: $0.15 in / $0.6 out / $0.003 cache hit.",
    ],
  },

  // ---------------- Groq (hosted open-weight) ----------------
  {
    key: "groq-flagship",
    provider: "groq",
    tier: "flagship",
    displayName: "GPT-OSS 120B (Groq)",
    apiModelId: "openai/gpt-oss-120b",
    pricing: {
      inputPerM: 0.33,
      outputPerM: 0.71,
      cacheReadPerM: null,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: GROQ_URL,
    checkedOn: CHECKED,
    notes: [
      "Largest priced production model on Groq's models page. Cache and batch pricing are not shown there.",
    ],
  },
  {
    key: "groq-mid",
    provider: "groq",
    tier: "mid",
    displayName: "Llama 3.3 70B Versatile (Groq)",
    apiModelId: "llama-3.3-70b-versatile",
    pricing: null,
    sourceUrl: GROQ_URL,
    checkedOn: CHECKED,
    notes: [
      "Groq's models page lists this model's pricing as 'contact sales', so there is no public price to use.",
    ],
  },
  {
    key: "groq-small",
    provider: "groq",
    tier: "small",
    displayName: "GPT-OSS 20B (Groq)",
    apiModelId: "openai/gpt-oss-20b",
    pricing: {
      inputPerM: 0.17,
      outputPerM: 0.36,
      cacheReadPerM: null,
      cacheWritePerM: null,
      batchInputPerM: null,
      batchOutputPerM: null,
      batchCacheReadPerM: null,
    },
    sourceUrl: GROQ_URL,
    checkedOn: CHECKED,
    notes: [
      "llama-3.1-8b-instant is smaller but its pricing is 'contact sales', so the smallest priced model is used.",
    ],
  },
];