# PRICING_SOURCES

Every price used by the Tokenwise cost engine, with the official page it came from and the date it was checked. The source of truth in code is `src/lib/catalog/models.ts`; the tables in this file were generated from that file on 2026-12-21 and compared field by field, so the two agree.

## Conventions

- **Currency and unit:** all prices are USD per **1,000,000 tokens** (per 1M), never per token and never per 1K.
- **Input** and **output** are the standard (non-cached, non-batch) prices. **Cache read** is the discounted price for cached input and is *not* the standard input price. **Cache write** is the price of writing a prefix into the cache, where a provider charges one. **Batch** prices apply to asynchronous batch jobs and are separate from real-time prices.
- **n/a** means the provider's official page does not publish that value or does not offer the feature. It is stored as `null`, never as 0 and never as a guess. A model with no published input and output price is not costed and is never recommended.
- **Verification dates:** prices were read from the official pages on **2026-12-17 to 2026-12-18** (catalogue `checkedOn` = 2026-12-18) and the caching rules on **2026-12-19**. They were **not re-read on 2026-12-21**; no re-verification is claimed for today.
- **Cache-write column:** OpenAI cache writes (1.25x input) are documented in gap 12. The Anthropic cache-write values in the catalogue (1.25x input) were not individually noted in the earlier version of this file; they come from the catalogue's Anthropic pricing source, and should be re-confirmed against the page before submission.

## Providers and official sources

| Provider | Official pricing source | Checked |
|---|---|---|
| OpenAI | https://developers.openai.com/api/docs/pricing | 2026-12-18 |
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-18 |
| Google Gemini | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-18 |
| Mistral | https://docs.mistral.ai/inference/pricing (model IDs and deprecations: https://docs.mistral.ai/models.md) | 2026-12-18 |
| DeepSeek | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-18 |
| Groq (open-weight models served by a hosted provider) | https://console.groq.com/docs/models | 2026-12-18 |

**Together AI is not in the catalogue.** The assignment requires at least one open-weight model on a hosted provider ("e.g., Llama on Groq or Together"); Groq satisfies that. Groq's Llama 3.3 70B is listed as "contact sales", so the two priced Groq models are the open-weight GPT-OSS models. No Together AI price is used or claimed anywhere.

## Prices used (generated from `models.ts`)

| Catalogue key | Provider | Model | API model ID | Tier | Input | Output | Cache read | Cache write | Batch in | Batch out | Batch cache read | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `openai-flagship` | OpenAI | GPT-6.3 Astra | `gpt-6.3-astra` | Flagship | 8 | 40 | 0.4 | 10 | 4 | 20 | 0.2 | - |
| `openai-mid` | OpenAI | GPT-6.1 Terra | `gpt-6.1-terra` | Mid | 1 | 5 | 0.1 | 1.25 | 0.5 | 2.5 | 0.025 | Cache-read and batch-cache-read flagged UNVERIFIED (gap 11); engine ignores them |
| `openai-small` | OpenAI | GPT-6 Luna | `gpt-6-luna` | Small | 0.1 | 0.5 | 0.01 | 0.125 | 0.05 | 0.25 | 0.005 | - |
| `anthropic-flagship` | Anthropic | Claude Fable 5.2 | `claude-fable-5-2` | Flagship | 8 | 40 | 0.2 | 10 | 4 | 20 | n/a | - |
| `anthropic-mid` | Anthropic | Claude Sonnet 5.5 | `claude-sonnet-5-5` | Mid | 2 | 10 | 0.1 | 2.5 | 1 | 5 | n/a | - |
| `anthropic-small` | Anthropic | Claude Haiku 5.5 | `claude-haiku-5-5` | Small | 0.1 | 0.5 | 0.01 | 0.125 | 0.05 | 0.25 | n/a | - |
| `google-flagship` | Google Gemini | Gemini 3.5 Flash | `gemini-3.5-flash` | Flagship | 1.5 | 9 | 0.15 | n/a | 0.75 | 4.5 | 0.075 | Gemini 3.5 Flash used as flagship (gap 8) |
| `google-mid` | Google Gemini | Gemini 2.5 Flash | `gemini-2.5-flash` | Mid | 0.3 | 2.5 | 0.03 | n/a | 0.15 | 1.25 | 0.03 | - |
| `google-small` | Google Gemini | Gemini 2.5 Flash-Lite | `gemini-2.5-flash-lite` | Small | 0.1 | 0.4 | 0.01 | n/a | 0.05 | 0.2 | 0.01 | - |
| `mistral-flagship` | Mistral | Mistral Large 4 | not published | Flagship | 0.7 | 2.1 | 0.07 | n/a | n/a | n/a | n/a | API ID not published |
| `mistral-mid` | Mistral | Mistral Small 4 | `mistral-small-latest` | Mid | 0.15 | 0.6 | 0.015 | n/a | n/a | n/a | n/a | - |
| `mistral-small` | Mistral | Ministral 3 3B | `ministral-3b-latest` | Small | 0.1 | 0.1 | 0.01 | n/a | n/a | n/a | n/a | - |
| `deepseek-flagship` | DeepSeek | DeepSeek V4 Pro | `deepseek-v4-pro` | Flagship | 1.32 | 3.96 | 0.044 | n/a | n/a | n/a | n/a | Peak-hour rate used (conservative) |
| `deepseek-mid` | DeepSeek | No mid-tier model offered | not published | Mid | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Provider offers no mid-tier model; not costed |
| `deepseek-small` | DeepSeek | DeepSeek V4.1 Flash | `deepseek-flash` | Small | 0.3 | 1.2 | 0.006 | n/a | n/a | n/a | n/a | Peak-hour rate used (conservative) |
| `groq-flagship` | Groq | GPT-OSS 120B (Groq) | `openai/gpt-oss-120b` | Flagship | 0.33 | 0.71 | n/a | n/a | n/a | n/a | n/a | - |
| `groq-mid` | Groq | Llama 3.3 70B Versatile (Groq) | `llama-3.3-70b-versatile` | Mid | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Priced 'contact sales'; not costed |
| `groq-small` | Groq | GPT-OSS 20B (Groq) | `openai/gpt-oss-20b` | Small | 0.17 | 0.36 | n/a | n/a | n/a | n/a | n/a | - |

## Per-provider list (assignment format)

### OpenAI

- GPT-6.3 Astra: input $8 / output $40 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-18
- GPT-6.1 Terra: input $1 / output $5 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-18
- GPT-6 Luna: input $0.1 / output $0.5 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-18

### Anthropic

- Claude Fable 5.2: input $8 / output $40 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-18
- Claude Sonnet 5.5: input $2 / output $10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-18
- Claude Haiku 5.5: input $0.1 / output $0.5 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-18

### Google Gemini

- Gemini 3.5 Flash: input $1.5 / output $9 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-18
- Gemini 2.5 Flash: input $0.3 / output $2.5 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-18
- Gemini 2.5 Flash-Lite: input $0.1 / output $0.4 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-18

### Mistral

- Mistral Large 4: input $0.7 / output $2.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-18
- Mistral Small 4: input $0.15 / output $0.6 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-18
- Ministral 3 3B: input $0.1 / output $0.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-18

### DeepSeek

- DeepSeek V4 Pro: input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-18
- No mid-tier model offered: **no verified price** (not costed) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-18
- DeepSeek V4.1 Flash: input $0.3 / output $1.2 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-18

### Groq

- GPT-OSS 120B (Groq): input $0.33 / output $0.71 per 1M tokens — https://console.groq.com/docs/models — checked 2026-12-18
- Llama 3.3 70B Versatile (Groq): **no verified price** (not costed) — https://console.groq.com/docs/models — checked 2026-12-18
- GPT-OSS 20B (Groq): input $0.17 / output $0.36 per 1M tokens — https://console.groq.com/docs/models — checked 2026-12-18

Prompt-caching write/read prices are in the table above; the rules that decide when a caching saving is claimed are at the end of this file.

## How pricing changes affect the application

- A price change means editing one entry in `models.ts` and its `checkedOn` date; the engine, the report and the tests read from the catalogue, so no calculation code changes.
- Saved public reports are **snapshots**. They keep the numbers calculated when they were saved, plus `catalog_checked_on` (the oldest check date among priced models at save time) and `engine_version`. A later price change does not alter an old report, which also means old reports can become out of date.
- `catalog.test.ts` checks that every model has an official `https` source and a checked date, that missing prices are `null`, that every unpriced or unverified item has an explanation, and that every source URL appears in this file.
- There is no automatic price monitoring. Prices must be re-checked by hand.

## Known gaps, assumptions and items to re-verify before submitting

1. **Anthropic Fable 5.2 cache read ($0.20): RESOLVED 2026-12-19.** Anthropic's pricing page states Fable 5.2 and Mythos 5.2 cache reads at 0.025x of input ($8 x 0.025 = $0.20), Opus 5.5 and Sonnet 5.5 at 0.05x, and all other models at 0.1x. $0.20 is consistent with that.
2. **Anthropic batch + caching.** The page says the two discounts combine, but gives no standalone batch cache-read price, so `batchCacheReadPerM` is `null`. The cost engine must compute this from the documented multipliers, not assume it.
3. **Mistral Large 4 API ID** is not shown on the pricing page, so `apiModelId` is `null` (unverified).
4. **Mistral mid-tier.** Mistral Medium 3.5 is marked deprecated in the models docs (retirement 2027-04-30), so Mistral Small 4 is used as the mid tier. The tier names are our grouping, not Mistral's.
5. **Mistral batch discount** is not published on the pricing page, so batch savings are unavailable for Mistral.
6. **DeepSeek** lists only two models, so there is no mid tier. Prices use the higher peak-hour rate (01:00-04:00 and 06:00-10:00 UTC on weekdays) to stay conservative; off-peak is half. No batch API is published.
7. **Groq.** Llama models are priced "contact sales" on the models page, so they are unavailable. The smallest *priced* model (GPT-OSS 20B) is used for the small tier. No cache or batch prices are shown.
8. **Google.** Flagship is Gemini 3.5 Flash, which the page calls its most intelligent model, because the Pro-class model is still a preview. Context-cache storage fees are not modelled. Text/image/video rates are used, not audio.
9. **Long-context tiers** (OpenAI above 272K input tokens, Anthropic Haiku above 100K) are not modelled; standard short-context rates are used.
10. **Fetch caveat.** Some pages were read through a text-extraction tool that returned stored copies. Before submitting, open each URL in a browser and confirm the numbers and model names match.
11. **OpenAI GPT-6.1 Terra cache read: UNVERIFIED.** The pricing page lists $0.10, but OpenAI's prompt-caching guide gives 0.05x ($0.05) for Terra. The catalogue keeps $0.10 but marks it (and the dependent batch cache-read $0.025) `unverified`; the engine ignores both and claims no caching saving for Terra until the two pages agree.
12. **OpenAI cache writes.** The caching guide states writes cost 1.25x the uncached input rate at the default 30-minute lifetime (`cacheWritePerM` = 1.25 x input). Source: https://developers.openai.com/api/docs/guides/prompt-caching, checked 2026-12-19.

## Prompt-cache rules (`src/lib/catalog/cache-rules.ts`)

Checked 2026-12-19. A saving is claimed only where **both** the minimum prefix and the lifetime are stated by the provider.

| Provider | Minimum cacheable prefix | Lifetime | Source | Used? |
|---|---|---|---|---|
| Anthropic (Fable 5.2, Sonnet 5.5, Haiku 5.5) | 512 tokens | 5 minutes, refreshed on each read | https://platform.claude.com/docs/en/build-with-claude/prompt-caching | Yes |
| OpenAI (GPT-6.x, "GPT-5.6 and later") | 1,024 tokens | 30 minutes default | https://developers.openai.com/api/docs/guides/prompt-caching | Yes (Terra excluded, gap 11) |
| Google Gemini | 2,048 (2.5 Flash); not listed for 3.5 Flash / 2.5 Flash-Lite | not stated | https://ai.google.dev/gemini-api/docs/caching | No: lifetime not published |
| Mistral | 64 tokens | not stated | https://docs.mistral.ai/inference/conversations/advanced/prompt-caching | No: lifetime not published |
| DeepSeek | not stated | "a few hours to a few days", best-effort | https://api-docs.deepseek.com/guides/kv_cache | No: no numeric rule |
| Groq | n/a | n/a | n/a | No cache price |