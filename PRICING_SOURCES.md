# PRICING_SOURCES

Where every price in `src/lib/catalog/models.ts` comes from. All prices are USD per 1,000,000 tokens, read from the provider's official pricing page on **2026-12-18** (pages fetched 2026-12-17 to 2026-12-18). Nothing was taken from memory or third-party price trackers.

If a page did not publish a value, the catalogue stores `null` (unavailable). It is never guessed.

| Provider | Official source | Checked |
|---|---|---|
| OpenAI | https://developers.openai.com/api/docs/pricing | 2026-12-18 |
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-18 |
| Google Gemini | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-18 |
| Mistral | https://docs.mistral.ai/inference/pricing (model IDs and deprecations: https://docs.mistral.ai/models.md) | 2026-12-18 |
| DeepSeek | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-18 |
| Groq | https://console.groq.com/docs/models | 2026-12-18 |

## Prices used

| Catalogue key | Model (API ID) | Input | Output | Cache read | Batch in / out |
|---|---|---|---|---|---|
| openai-flagship | GPT-6.3 Astra (`gpt-6.3-astra`) | 8.00 | 40.00 | 0.40 | 4.00 / 20.00 |
| openai-mid | GPT-6.1 Terra (`gpt-6.1-terra`) | 1.00 | 5.00 | 0.10 (UNVERIFIED, see gap 11) | 0.50 / 2.50 |
| openai-small | GPT-6 Luna (`gpt-6-luna`) | 0.10 | 0.50 | 0.01 | 0.05 / 0.25 |
| anthropic-flagship | Claude Fable 5.2 (`claude-fable-5-2`) | 8.00 | 40.00 | 0.20 | 4.00 / 20.00 |
| anthropic-mid | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2.00 | 10.00 | 0.10 | 1.00 / 5.00 |
| anthropic-small | Claude Haiku 5.5 (`claude-haiku-5-5`) | 0.10 | 0.50 | 0.01 | 0.05 / 0.25 |
| google-flagship | Gemini 3.5 Flash (`gemini-3.5-flash`) | 1.50 | 9.00 | 0.15 | 0.75 / 4.50 |
| google-mid | Gemini 2.5 Flash (`gemini-2.5-flash`) | 0.30 | 2.50 | 0.03 | 0.15 / 1.25 |
| google-small | Gemini 2.5 Flash-Lite (`gemini-2.5-flash-lite`) | 0.10 | 0.40 | 0.01 | 0.05 / 0.20 |
| mistral-flagship | Mistral Large 4 (ID not published) | 0.70 | 2.10 | 0.07 | not published |
| mistral-mid | Mistral Small 4 (`mistral-small-latest`) | 0.15 | 0.60 | 0.015 | not published |
| mistral-small | Ministral 3 3B (`ministral-3b-latest`) | 0.10 | 0.10 | 0.01 | not published |
| deepseek-flagship | DeepSeek V4 Pro (`deepseek-v4-pro`), peak rate | 1.32 | 3.96 | 0.044 | not published |
| deepseek-mid | none offered | n/a | n/a | n/a | n/a |
| deepseek-small | DeepSeek V4.1 Flash (`deepseek-flash`), peak rate | 0.30 | 1.20 | 0.006 | not published |
| groq-flagship | GPT-OSS 120B (`openai/gpt-oss-120b`) | 0.33 | 0.71 | not published | not published |
| groq-mid | Llama 3.3 70B (`llama-3.3-70b-versatile`) | contact sales | contact sales | n/a | n/a |
| groq-small | GPT-OSS 20B (`openai/gpt-oss-20b`) | 0.17 | 0.36 | not published | not published |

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
