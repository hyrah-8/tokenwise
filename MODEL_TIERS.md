# Model tiers and catalogue methodology

This document describes how Tokenwise models the LLM market: which models are in the catalogue, how they are grouped into tiers, how a workload's quality requirement is mapped to a minimum tier, and what the engine does when a price is missing.

Sources of truth in the repository:

| Topic | File |
|---|---|
| Models, prices, API IDs, notes | `src/lib/catalog/models.ts` |
| Catalogue types | `src/lib/catalog/types.ts` |
| Prompt-cache rules (minimum prefix, lifetime) | `src/lib/catalog/cache-rules.ts` |
| Quality-to-tier mapping and engine defaults | `src/lib/engine/config.ts` |
| Model selection logic | `src/lib/engine/analyze.ts` |
| Price provenance and known gaps | `PRICING_SOURCES.md` |

> **Read this first.** The quality-to-tier mapping in section 7 is a **product judgement, not a benchmark result**. Tokenwise has not measured any model on any task and does not claim that a smaller model matches a larger one's quality. The report tells users to test any change on their own prompts before switching.

---

## 1. Introduction

Tokenwise estimates what a user could save on LLM API spend. To suggest "a cheaper model that is still good enough", it needs a coarse, explainable way to compare models. Instead of ranking individual models by benchmark scores (which would require evidence the project does not have), it uses three **tiers** per provider and a fixed matrix saying which tier is acceptable for each quality requirement and task type.

The catalogue is a typed TypeScript module, not a database table. Every entry carries its source URL, the date it was checked, and caveat notes.

## 2. Model tier definitions

| Tier | Catalogue label | Rank in engine | Meaning in Tokenwise |
|---|---|---|---|
| `flagship` | Flagship | 2 | The provider's most capable model that has published pricing in the catalogue. |
| `mid` | Mid-tier | 1 | A cheaper general-purpose model from the same provider. |
| `small` | Smallest | 0 | The provider's cheapest priced model. |

`TIER_RANK` in `config.ts` is `{ small: 0, mid: 1, flagship: 2 }`. A model is acceptable for a workload when its rank is greater than or equal to the rank of the minimum tier for that workload.

Tier assignment is an editorial decision, made per provider when the catalogue was built. It is based on how each provider's own pricing page positions its models (for example, which model it calls its most capable) and on price. It is **not** derived from benchmarks. Tiers are only comparable **within one provider**: a "mid" model from one vendor is not claimed to equal a "mid" model from another.

## 3. Flagship models

| Provider | Model | API model ID |
|---|---|---|
| OpenAI | GPT-6.3 Astra | `gpt-6.3-astra` |
| Anthropic | Claude Fable 5.2 | `claude-fable-5-2` |
| Google Gemini | Gemini 3.5 Flash | `gemini-3.5-flash` |
| Mistral | Mistral Large 4 | *not stated by the pricing page (null)* |
| DeepSeek | DeepSeek V4 Pro | `deepseek-v4-pro` |
| Groq | GPT-OSS 120B (Groq) | `openai/gpt-oss-120b` |

Notes recorded in the catalogue:

- **Gemini 3.5 Flash** is used as Google's flagship because the pricing page labels it "our most intelligent model"; the Pro-class model is still a preview.
- **Claude Fable 5.2**: Opus 5.5 is also current but sits between flagship and mid, so it is not in the three-tier catalogue.
- **Mistral Large 4**: the pricing page does not state an API model ID, so `apiModelId` is `null` rather than a guess.
- **DeepSeek V4 Pro** uses peak-hour rates (the conservative case).
- **Groq GPT-OSS 120B** is the largest priced production model on Groq's models page.

## 4. Mid-tier models

| Provider | Model | API model ID |
|---|---|---|
| OpenAI | GPT-6.1 Terra | `gpt-6.1-terra` |
| Anthropic | Claude Sonnet 5.5 | `claude-sonnet-5-5` |
| Google Gemini | Gemini 2.5 Flash | `gemini-2.5-flash` |
| Mistral | Mistral Small 4 | `mistral-small-latest` |
| DeepSeek | *none offered* | `null` (no pricing) |
| Groq | Llama 3.3 70B Versatile (Groq) | `llama-3.3-70b-versatile` (**no public price**) |

- **Mistral Small 4** is used as mid-tier because Mistral Medium 3.5 is marked deprecated in the models docs (retirement 2027-04-30). The catalogue also records a pinned ID, `mistral-small-2603`.
- **DeepSeek** lists only two models on its pricing page, so a mid tier does not exist and is not invented. The catalogue entry exists with `pricing: null`.
- **Groq Llama 3.3 70B Versatile** is listed as "contact sales" on Groq's models page, so no public price exists.

## 5. Small models

| Provider | Model | API model ID |
|---|---|---|
| OpenAI | GPT-6 Luna | `gpt-6-luna` |
| Anthropic | Claude Haiku 5.5 | `claude-haiku-5-5` |
| Google Gemini | Gemini 2.5 Flash-Lite | `gemini-2.5-flash-lite` |
| Mistral | Ministral 3 3B | `ministral-3b-latest` (pinned ID `ministral-3b-2512`) |
| DeepSeek | DeepSeek V4.1 Flash | `deepseek-flash` |
| Groq | GPT-OSS 20B (Groq) | `openai/gpt-oss-20b` |

- **Gemini 2.5 Flash-Lite** is cheaper than Gemini 3.1 Flash-Lite ($0.25 / $1.50), so it is the smallest tier here.
- **Groq GPT-OSS 20B** is used because `llama-3.1-8b-instant` is smaller but its pricing is "contact sales".

## 6. Provider-by-provider catalogue

All prices are USD per 1,000,000 tokens, copied from `src/lib/catalog/models.ts`. A dash (`-`) means the field is `null`: the provider's page does not publish it. **A dash never means free.** Standard short-context rates are used; see section 12 for what is not modelled.

Source pages and check dates (`checkedOn`): prices **2026-12-18** for every entry; two OpenAI and Anthropic cache fields were re-checked on 2026-12-19 (see `PRICING_SOURCES.md`).

| Provider | Pricing source |
|---|---|
| OpenAI | https://developers.openai.com/api/docs/pricing |
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing |
| Google Gemini | https://ai.google.dev/gemini-api/docs/pricing |
| Mistral | https://docs.mistral.ai/inference/pricing |
| DeepSeek | https://api-docs.deepseek.com/quick_start/pricing |
| Groq | https://console.groq.com/docs/models |

### OpenAI

| Tier | Model | Input | Output | Cache read | Cache write | Batch in / out | Batch cache read |
|---|---|---|---|---|---|---|---|
| Flagship | GPT-6.3 Astra | 8 | 40 | 0.4 | 10 | 4 / 20 | 0.2 |
| Mid | GPT-6.1 Terra | 1 | 5 | 0.1 (**unverified**) | 1.25 | 0.5 / 2.5 | 0.025 (**unverified**) |
| Small | GPT-6 Luna | 0.1 | 0.5 | 0.01 | 0.125 | 0.05 / 0.25 | 0.005 |

OpenAI cache-write prices are 1.25x the input price, the default 30-minute rate stated in OpenAI's prompt-caching guide. Astra's notes also say standard short-context rates (up to 272K input tokens) are used and long-context rates are not modelled.

### Anthropic

| Tier | Model | Input | Output | Cache read | Cache write (5 min) | Batch in / out | Batch cache read |
|---|---|---|---|---|---|---|---|
| Flagship | Claude Fable 5.2 | 8 | 40 | 0.2 | 10 | 4 / 20 | - |
| Mid | Claude Sonnet 5.5 | 2 | 10 | 0.1 | 2.5 | 1 / 5 | - |
| Small | Claude Haiku 5.5 | 0.1 | 0.5 | 0.01 | 0.125 | 0.05 / 0.25 | - |

Fable's cache read is 0.025x of input (a lower multiple than most models); this was re-checked on 2026-12-19 against Anthropic's multiplier table. Haiku 5.5 rates apply to prompts up to 100,000 tokens; longer prompts cost more and are not modelled. The 1-hour cache write options are not modelled.

### Google Gemini

| Tier | Model | Input | Output | Cache read | Cache write | Batch in / out | Batch cache read |
|---|---|---|---|---|---|---|---|
| Flagship | Gemini 3.5 Flash | 1.5 | 9 | 0.15 | - | 0.75 / 4.5 | 0.075 |
| Mid | Gemini 2.5 Flash | 0.3 | 2.5 | 0.03 | - | 0.15 / 1.25 | 0.03 |
| Small | Gemini 2.5 Flash-Lite | 0.1 | 0.4 | 0.01 | - | 0.05 / 0.2 | 0.01 |

Audio input is priced higher and is not modelled for Gemini 2.5 Flash. Context-cache storage fees are not modelled.

### Mistral

| Tier | Model | Input | Output | Cache read | Cache write | Batch |
|---|---|---|---|---|---|---|
| Flagship | Mistral Large 4 | 0.7 | 2.1 | 0.07 | - | none published |
| Mid | Mistral Small 4 | 0.15 | 0.6 | 0.015 | - | none published |
| Small | Ministral 3 3B | 0.1 | 0.1 | 0.01 | - | none published |

### DeepSeek

| Tier | Model | Input | Output | Cache read | Cache write | Batch |
|---|---|---|---|---|---|---|
| Flagship | DeepSeek V4 Pro | 1.32 | 3.96 | 0.044 | - | none published |
| Mid | *no model offered* | - | - | - | - | - |
| Small | DeepSeek V4.1 Flash | 0.3 | 1.2 | 0.006 | - | none published |

Peak-hour rates are used (the conservative case). Off-peak rates are half, per the catalogue notes: V4 Pro $0.66 in / $1.98 out / $0.022 cache hit; V4.1 Flash $0.15 in / $0.6 out / $0.003 cache hit. Peak is 01:00-04:00 and 06:00-10:00 UTC on weekdays (as recorded in the catalogue for V4 Pro).

### Groq (hosted open-weight models)

| Tier | Model | Input | Output | Cache read | Batch |
|---|---|---|---|---|---|
| Flagship | GPT-OSS 120B (Groq) | 0.33 | 0.71 | not shown on page | not shown on page |
| Mid | Llama 3.3 70B Versatile (Groq) | **no public price** | - | - | - |
| Small | GPT-OSS 20B (Groq) | 0.17 | 0.36 | not shown on page | not shown on page |

## 7. Quality requirement mapping

The analyzer form asks for a quality requirement per workload. The mapping below is `MIN_TIER` in `src/lib/engine/config.ts`.

| Quality requirement (form label) | Value | Rule |
|---|---|---|
| Must stay frontier | `frontier` | Every task type requires `flagship`. The engine never suggests a downgrade or routing. |
| Good enough is fine | `good_enough` | Mid-tier for most tasks; the smallest tier for classification. |
| Cheapest that works | `cheapest` | The smallest tier, except code generation and agentic tasks, which need at least mid. |

**Disclosure:** this matrix encodes a product opinion about which tier is "good enough" for which kind of work. It is not backed by benchmark data, evaluation results or customer evidence. It exists so that recommendations are explainable and deterministic. Changing a cell in `MIN_TIER` changes every recommendation, and the unit tests assert the current values.

## 8. Task type mapping

Minimum tier by task type and quality requirement (copied from `MIN_TIER`):

| Task type (form label) | Value | `frontier` | `good_enough` | `cheapest` |
|---|---|---|---|---|
| Chat | `chat` | flagship | mid | small |
| Classification / Extraction | `classification` | flagship | small | small |
| Summarisation | `summarisation` | flagship | mid | small |
| Code generation | `code` | flagship | mid | mid |
| RAG / Q&A | `rag` | flagship | mid | small |
| Agentic / Multi-step | `agentic` | flagship | mid | mid |

## 9. Model selection logic

For each workload the engine (`analyzeLine` in `src/lib/engine/analyze.ts`):

1. Prices the current model at list price: requests x average tokens x published per-million prices.
2. Looks up the minimum tier from `MIN_TIER[quality][taskType]`. If the current model is already below that tier, it records that no cheaper model is suggested.
3. Builds candidate plans:
   - **Stay** on the current model (always present; it wins ties, so the engine never recommends a pointless change).
   - **Downgrade**: any priced model in scope that is cheaper at list price **and** whose tier rank is at least the minimum tier.
   - **Smart routing** (not for `frontier`): send a share of requests to a cheaper in-scope model and keep the rest on the current model. Viable only if the cost is still lower after the router's reading overhead. See below.
4. Evaluates each plan through the fixed lever order (strategy, then caching, then batch, then the committed-capacity discount) and selects the plan with the lowest final cost.

```mermaid
flowchart TD
    A[Workload: current model, volumes, task type, quality] --> B[List cost of current model]
    B --> C[MIN_TIER by quality and task type]
    C --> D{Quality = frontier?}
    D -- yes --> E[Plans: stay only, plus caching and batch]
    D -- no --> F[Candidate models in scope, priced and cheaper]
    F --> G[Downgrade plans: tier rank >= minimum tier]
    F --> H[Routing plans: cheaper model takes easy share]
    G --> I[Evaluate each plan: strategy, caching, batch, committed discount]
    H --> I
    E --> I
    I --> J[Pick lowest final cost; stay wins ties]
```

**Routing assumptions** (stated in the report and in `describeAssumptions`):

- The default split is **60% easy / 40% hard** (`routingEasyShare: 0.6`). This is a planning assumption; it is not measured on the user's traffic and not backed by a benchmark.
- The engine charges one read of every request's input at the cheaper model's input price as router overhead.
- The cheaper routing target is **not** required to meet the minimum tier, because the plan assumes only the "easy" share goes to it. This is an assumption about the user's traffic, not a verified capability.
- The report shows how the routing saving changes at a split 20 points lower, so users can see how sensitive it is.

**Engine defaults** (`DEFAULT_OPTIONS`, `BAND_THRESHOLDS`, `EFFICIENT_BELOW_PCT`):

| Setting | Value |
|---|---|
| Scope | `same_provider` |
| Routing easy-request share | 60% |
| Cache-hit ceiling | 90% |
| Committed-capacity discount (Meterline) | 20% |
| High genuine-savings threshold | $1,000 / month |
| Low savings threshold | $50 / month |
| "Already efficient" threshold | genuine savings below 5% of spend |

## 10. Same-provider comparison

The default scope is `same_provider`: a workload on an Anthropic model is only compared with other Anthropic models. The reason is that a tier label does not establish quality equivalence across vendors, so recommending a different vendor's "mid" model as a drop-in replacement would be an unsupported claim.

An `any_provider` scope exists in the engine (`EngineOptions.scope`) and is covered by tests, but it is **off by default**. When enabled, for a `frontier` workload the engine only considers other flagship-tier models and never routing. The assumption text in the report states that cross-vendor equivalence is then an assumption.

## 11. Missing or unavailable pricing

The catalogue distinguishes three situations:

| Situation | Catalogue representation | Engine behaviour |
|---|---|---|
| Whole model has no public price (`deepseek-mid`, `groq-mid`) | `pricing: null` | The model cannot be costed. `isPriced()` is false, so it is never suggested as a target. If a workload names it, the engine throws `UnpricedModelError` and the API rejects the workload. |
| An optional price is not published (for example cache or batch fields) | The field is `null` | No saving is claimed from that feature; the report notes it. `null` is never treated as zero. |
| A price exists but could not be verified | Listed in the model's `unverified` map | The engine nulls the field, claims no saving from it, and shows the reason. Currently only GPT-6.1 Terra's cache-read and batch cache-read prices. |

The Terra case: OpenAI's pricing page lists a $0.10 cache read, but OpenAI's prompt-caching guide gives a 0.05x multiplier (which would be $0.05). The two official pages disagree, so both Terra cache fields are flagged unverified instead of choosing one.

Mistral Large 4 has an unverified API model ID (`null`), but its prices are published and used.

## 12. Provider-specific limitations

| Provider | Limitation |
|---|---|
| OpenAI | Long-context rates (above 272K input tokens for Astra) are not modelled. 12-hour cache retention is not modelled. Terra cache-read price unverified. |
| Anthropic | Haiku 5.5 rates apply up to 100K-token prompts; longer prompts are not modelled. 1-hour cache writes are not modelled. No batch cache-read price is published, so batch and caching are not stacked on batch traffic. |
| Google Gemini | Context-cache storage fees are not modelled. Audio pricing is not modelled. Cache lifetime is not stated by the docs the project used (see below). |
| Mistral | No batch pricing published. Mistral Large 4's API model ID is not stated. Mid-tier chosen partly because Medium 3.5 is deprecated. |
| DeepSeek | Peak-hour prices are used. No batch API published. No mid-tier model. |
| Groq | Only the 120B and 20B models have public prices; Llama 3.3 70B and Llama 3.1 8B are "contact sales". No cache or batch prices on the models page. |

**Prompt-cache rules** (`src/lib/catalog/cache-rules.ts`, checked 2026-12-19). A caching saving is claimed only where the provider's docs state both a minimum cacheable prefix **and** a lifetime, and a cache price exists:

| Provider | Minimum prefix | Lifetime | Used for savings? |
|---|---|---|---|
| Anthropic (Fable 5.2, Sonnet 5.5, Haiku 5.5) | 512 tokens | 5 minutes, refreshed on each read | Yes |
| OpenAI (GPT-6.x) | 1,024 tokens | 30 minutes default | Yes, except Terra (unverified price) |
| Google Gemini | 2,048 stated for 2.5 Flash only; not stated for 3.5 Flash or 2.5 Flash-Lite | Not stated | No |
| Mistral | 64 tokens | Not stated | No |
| DeepSeek | Not stated | "A few hours to a few days", best-effort | No |
| Groq | n/a | n/a | No (no cache price) |

## 13. Pricing verification policy

Rules the catalogue follows (also in the header of `models.ts` and in `PRICING_SOURCES.md`):

1. Every number comes from the official page named in `sourceUrl`.
2. If a page does not publish a number, the field is `null`. It is never guessed, estimated, or copied from a third-party aggregator.
3. If official sources conflict, the field is marked `unverified` and excluded from calculations.
4. Every entry records `checkedOn` and any caveat in `notes`.
5. Tests (`src/lib/catalog/catalog.test.ts`) check structure: all six providers have all three tiers, keys are unique, every model has an official https source and a checked date, prices are sane where they exist, missing prices are `null` and never zero, every unpriced model and unverified model ID is explained, and every source URL is listed in `PRICING_SOURCES.md`. They do **not** re-fetch live prices.

Honest limitation: prices were collected by reading the providers' public pages through a web-fetch tool during development, and some pages may have been returned from cached copies. Before relying on or submitting these figures, open each `sourceUrl` in a browser and confirm the numbers.

## 14. Catalogue maintenance

To update a price or add a model:

1. Open the provider's official pricing page and read the value directly.
2. Edit the entry in `src/lib/catalog/models.ts`; use `null` for anything not published.
3. Update `checkedOn` and `notes`, and add the source and date to `PRICING_SOURCES.md`.
4. If cache behaviour is affected, update `src/lib/catalog/cache-rules.ts` with only documented values.
5. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.
6. Saved public reports are snapshots: they keep the numbers calculated when they were saved. They record `engine_version` and a catalogue check date. Changing the catalogue does not alter already-saved reports (although model display names are read from the live catalogue when a saved report is shown).

There is currently no automated price-refresh job and no alert when a provider changes prices.

## 15. Known limitations

- **Tier assignment and the quality matrix are judgement.** No benchmark, evaluation or customer evidence supports them.
- **Three tiers per provider is coarse.** Real model lineups have more steps, and some models (for example Anthropic Opus 5.5) are deliberately left out.
- **The 60/40 routing split is an assumption.** It is not measured.
- **Single average request size.** Each workload uses one average input and output token count; real traffic varies.
- **Quality change from switching models is not modelled**, nor is migration effort, latency, rate limits, or context-window differences.
- **Prices are a snapshot** (checked 2026-12-18 / 2026-12-19) and may change; there is no live price feed.
- **Some price fields are unavailable or unverified** (section 11), which makes the estimate for those models conservative: no saving is claimed where it cannot be justified.

## 16. Future improvements

These are not implemented:

- Evaluate models against a user's own prompts (or a published benchmark) before recommending a switch, replacing the judgement matrix with evidence.
- Measure the easy/hard split from sample traffic instead of assuming 60/40.
- A scheduled job to compare the catalogue against provider pricing pages and flag differences, plus a user-facing "prices changed" notice.
- Per-model long-context price tiers, cache storage fees, extended cache retention and off-peak pricing.
- More than three tiers per provider, and optional cross-provider recommendations with clearly labelled equivalence caveats.
- Resolve the Terra cache-read conflict with OpenAI documentation and restore the unverified fields.