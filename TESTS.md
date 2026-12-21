# Tokenwise Test Documentation

This document describes the automated tests that exist in the project, how to run them, and what they do and do not prove. Test names and counts were read from a real Vitest run (`npx vitest run --reporter=verbose`) on the latest project files. No coverage percentage is given because no coverage run was made.

## 1. Testing Strategy

The tests are unit tests and route-handler tests that run in Node with no network, database or API keys.

- **Pure logic is tested directly**: cost engine, catalogue, validation, workload operations, AI-output parsing, spend guard, email template, report-id and snapshot handling.
- **Route handlers are called as functions** (`POST(new Request(...))`) with external services replaced by mocks: Neon (`@/lib/db`), Resend (`resend`) and `fetch` for the Anthropic API. The leads test uses a small in-memory fake of the `reports` and `leads` tables keyed off the SQL text.

- **Selected privacy and security properties are tested:** savings do not double-count, unverified prices are excluded, public reports exclude personal data, and specific API error paths avoid exposing sensitive information. These tests do not prove that every code path is free of leaks.

- **Not covered by automated tests**: React components, browser behaviour, real Neon, real Resend, real Anthropic calls (see section 18).

## 2. Testing Framework

- Vitest 5.1.2, run with `vitest run` (`npm test`).
- Configuration (`vitest.config.mts`): `environment: "node"`, includes `src/**/*.test.ts`, and the alias `@` maps to `src`.
- Mocks use `vi.mock`, `vi.hoisted`, `vi.stubEnv` and `vi.spyOn(console, "error")`.
- Tests are `.test.ts` files placed next to the code they test. There is no React Testing Library or Playwright suite in the project.

## 3. Test Environment

- Node 22 in CI (`.github/workflows/ci.yml`). Vitest 5 requires Node 22.12 or newer (or 24).
- No `DATABASE_URL`, `RESEND_API_KEY` or `ANTHROPIC_API_KEY` is needed. Tests that need them stub them with fake values (for example `re_test_key`).
- Time-dependent tests (rate-limit windows, daily budget reset) pass explicit timestamps instead of waiting.

## 4. Test File Inventory

13 test files, 234 tests (counts from the verbose run).

| File | Tests | Covers |
| --- | ---: | --- |
| `src/lib/engine/engine.test.ts` | 34 | Core cost calculations and levers |
| `src/lib/engine/accuracy.test.ts` | 43 | Genuine vs Meterline savings, bands, caching rules, routing assumptions, unverified prices |
| `src/lib/catalog/catalog.test.ts` | 7 | Model catalogue integrity |
| `src/lib/workload/validate.test.ts` | 23 | Workload input validation |
| `src/lib/workload/ops.test.ts` | 12 | Adding, deleting, merging workloads |
| `src/lib/workload/storage.test.ts` | 8 | Form persistence in `localStorage` |
| `src/lib/intake/parse.test.ts` | 24 | AI output validation and fallbacks |
| `src/lib/intake/guard.test.ts` | 7 | AI spend cap and rate limit |
| `src/app/api/intake/route.test.ts` | 10 | `POST /api/intake` |
| `src/lib/reports.test.ts` | 15 | Report repository (`saveReport`, `getReport`, privacy) |
| `src/app/api/reports/route.test.ts` | 19 | `POST /api/reports` |
| `src/app/api/leads/route.test.ts` | 24 | `POST /api/leads` |
| `src/lib/email/report-email.test.ts` | 8 | Email template, site URL, contact URL |
| **Total** | **234** | |

## 5. Unit Testing

Unit tests cover selected pure-logic and server-side library modules under `src/lib`. They do not cover every file or every behaviour in that directory. The most relevant groups:

- **Workload operations (12)**: lines get unique ids; numeric volume fields start empty (no guessed defaults); the maximum of 10 workloads is enforced; deleting never removes the last line; unknown ids are ignored; changing provider selects a valid priced model; editing a field clears its AI marker; merging AI results replaces a single blank line or appends to filled lines.
- **Form persistence (8)**: save and restore including AI markers; `null` when empty; corrupt JSON is recovered and cleared; outdated payloads rejected; a stale model key is repaired; unavailable or full storage does not throw; reset clears; nothing resembling an API key is stored.
- **Catalogue (7)**: six providers with three tiers; unique keys; official `https` source and checked date for every model; sane prices; missing prices are `null`, never zero; every unpriced or unverified model is explained; every source URL appears in `PRICING_SOURCES.md`.

## 6. Cost Engine Testing

`engine.test.ts` (34 tests) checks the arithmetic and each lever:

- **Current cost**: tokens x published list price; sums across workloads; unaffected by caching or batch settings; refuses a model with no published price.
- **Model downgrade**: cheapest model meeting the quality tier; the 20% committed discount applied last; never downgrades when the user must stay frontier; smallest model for simple classification; code generation kept at mid tier or better; no recommendation when already cheapest suitable; provider scope (same provider by default, wider on request).
- **Prompt caching**: published cache-read price with misses priced as cache writes; provider cache-write price where published; zero with no repeated prefix; no claim without a published cache price.
- **Batch pricing**: published batch rates on the batch-eligible share only; zero when nothing is eligible; no claim without a published batch price; no stacking with caching when no batch cache price is published; batch never raises cost.
- **Smart routing**: a stated 60/40 split with a charge for reading each request; custom split option; never offered for frontier-only; split stated in assumptions.
- **No double counting**: caching applied on the target model; downgrade and routing never combined; lever savings add up exactly to total savings across models and settings; totals equal the sum of lines and annual equals 12 x monthly; deterministic output.
- **Honest outcomes**: low band when already efficient; high band for large savings; empty report for no workloads; warning when the current model is below the requested quality; up to three options, best first.

## 7. Accuracy Testing

`accuracy.test.ts` (43 tests) holds the rules added to make the report trustworthy. These are the project's "accuracy" tests; they check internal consistency against stated rules and published prices in the catalogue. They are not a comparison with real bills.

- **Meterline discount is separate (4)**: a downgrade workload splits into $2,100 genuine plus $140 Meterline; totals use the same split; a workload that cannot improve shows zero genuine savings and only the 20%; the discount can be switched off.
- **Already-efficient workloads (4)**: no invented optimization savings; honest explanation with the Meterline part separate; not flagged efficient when real savings exist; 5% threshold on genuine savings.
- **Frontier-only (3)**: no downgrade or routing on any model in the same provider; only another flagship when other providers are allowed; caching still counts as genuine savings.
- **Savings bands (6)**: high from $1,000 a month of genuine savings; medium between $50 and $1,000; low under $50; exact boundaries; never `high` from the Meterline discount alone; decided by the sum across workloads.
- **Per-workload lines (3)**: own savings and percentage; one-sentence explanation uses the real figures; names every contributing lever and only those.
- **Cache eligibility and assumptions (11)**: refuse below the provider minimum (Anthropic 512); allow exactly at the minimum; OpenAI's own 1,024 minimum; hit rate scales with the chance the cache is still warm; longer lifetime gives a higher hit rate; no saving when traffic is too sparse; batch traffic does not keep the real-time cache warm; 90% ceiling for busy traffic; nothing claimed where rules are not stated; every cache rule is sourced and only fully verified entries are usable; assumptions documented in the report.
- **Routing assumptions (3)**: split, router reading cost and sensitivity reported; notes say the split is a planning assumption; limits stated.
- **No double counting (2)**: genuine plus Meterline equals total for every model and setting; caching charged once when routing splits traffic.
- **Missing or unverified prices (7)**: unpriced models refused (Groq Llama, DeepSeek mid); never suggested as a downgrade target; no caching claim without a cache price; the GPT-6.1 Terra cache-read price flagged unverified is ignored and mentioned; no batch-cache stacking from an unverified price; a model with only an unverified optional price is still costed; no field flagged unverified ever reaches a calculation.

## 8. Workload Validation Testing

`validate.test.ts` (23 tests): complete valid workload returns numbers; every numeric field required; provider, task type and quality required; monthly requests rejected when negative, zero, non-numeric, decimal, infinite or absurdly large; negative and non-numeric token counts rejected with a helpful message; percentage boundaries (0 and 100 accepted, fractional accepted, -0.1, -1, 100.1, 101 and 1000 rejected); model must belong to the provider, have an official price and exist; a list is valid only when every line is valid and is invalid when empty.

## 9. AI Intake Testing

Three files, 41 tests. The Anthropic API is never called: `fetch` is mocked.

- **`parse.test.ts` (24)**: well-formed output builds drafts; code fences and surrounding chatter tolerated; several workloads; rejects negative requests, percentage over 100, unknown provider, unknown task type, fractional tokens, missing field, bad source value; unknown numbers left blank and marked; inferred values marked for review; unknown percentages default to 0 and flagged; no model picked when no provider named; provider plus tier maps onto the catalogue; falls back to a priced model; friendly messages for invalid JSON, truncated JSON, empty list, server errors and unexpected output; never throws on network failure; `PROMPTS.md` contains the exact system prompt used in code.
- **`guard.test.ts` (7)**: daily cap is well under the $5 hard limit; price comes from the catalogue; per-IP rate limit; allowed again after the window; spending stops at the budget and never overshoots; resets on a new UTC day; reservation settles to real cost or keeps worst case when unknown.
- **`intake/route.test.ts` (10)**: 503 with a manual-form message without an API key; extracts workloads from a valid reply; key only in a server-side header and output tokens capped; 502 for invalid JSON, schema failure and upstream error; 504 on timeout; rejects too-short, too-long and malformed input without calling the AI; rate limits repeated calls; refuses once the daily budget is exhausted.

## 10. API Testing

| Route | Tests | Status codes exercised |
| --- | ---: | --- |
| `POST /api/intake` | 10 | 200, 400, 429, 502, 503, 504 |
| `POST /api/reports` | 19 | 201, 400, 413, 422, 429, 503 |
| `POST /api/leads` | 24 | 200 (sent, already sent, in progress, honeypot), 400, 404, 413, 429, 502, 503 |

`reports/route.test.ts` (19): saves a valid workload and returns id and share URL; recalculates on the server and stores that result; ignores client-supplied ids; rejects supplied totals or a finished report; rejects personal fields smuggled into a workload; rejects non-JSON, wrong shape and types, empty list, too many workloads, unknown model, model from another provider, invalid provider/task type/quality, unpriced model, out-of-range numbers; names which workload is wrong; 413 for an oversized body and for a declared content-length over the limit; 429 with `Retry-After` per IP without affecting other IPs; 503 with a generic message and no internal detail.

## 11. Report Testing

`src/lib/reports.test.ts` (15):

- Report ids: accepts a v4 UUID and rejects anything else.
- `saveReport`: inserts one parameterised row with a fresh id, the engine version and catalogue date; rejects when the database fails; the catalogue date is an ISO date.
- `getReport`: returns the snapshot exactly as stored; binds the id as a parameter; `null` for an unknown id; `null` for a malformed id without touching the database; `null` for a row with an unexpected shape; accepts a string timestamp; lets a database failure surface so the page can avoid a false 404.
- Privacy: only whitelisted workload fields are stored and returned; personal fields are never written; the report snapshot has no personal-data keys; a stored row carrying extra personal fields is returned without them.

The public page (`/r/[id]`), its metadata and the Open Graph image have **no automated tests**.

## 12. Lead Capture and Email Testing

`leads/route.test.ts` (24) uses an in-memory fake database and a mocked Resend client. Real delivery has been checked only manually by the owner (see section 18).

- **Success (3)**: stores the lead, emails the link and marks it `sent`; email uses the stored report's numbers; company and role optional.
- **Invalid input (7)**: invalid email; invalid report id without touching the database; 404 for a well-formed id that is not a saved report; spend band not on the allowlist or missing; over-long and control-character fields; browser-supplied totals and other unknown fields; non-JSON body.
- **Size and rate limit (3)**: oversized body 413; declared content-length over the limit; 429 with `Retry-After`.
- **Duplicates (3)**: no second lead or email for the same report and email; no second send while one is in progress; the same email on a different report is allowed.
- **Honeypot (1)**: pretends to succeed but stores and sends nothing.
- **Database failure (1)**: 503 with a generic message, nothing sent, no leak of credentials or host in the response or in logs.
- **Email delivery (4)**: Resend rejection keeps the lead, marks it `failed`, returns 502 and keeps the address and key out of the response and logs; Resend throwing marks the lead `failed`; unconfigured email fails safely without calling Resend; a failed delivery can be retried on the same lead and then sends exactly once.
- **Privacy (2)**: email, company and role stay out of the report snapshot and its queries; personal details are never written to the `reports` table.

`report-email.test.ts` (8): HTML escaping; company name escaped and never emitted as markup; four headline numbers, public link and disclaimer present; Meterline invitation only for high savings and only with a configured link; honest text when already efficient; `resolveSiteUrl` returns an origin and rejects bad values; localhost fallback only outside production; `getMeterlineContactUrl` accepts `https` and `mailto` only and returns `null` when unset.

## 13. Database-Related Testing

No test uses a real database. Database behaviour is tested against mocks:

- `reports.test.ts` mocks `@/lib/db` and asserts the SQL text is parameterised and the bound values are correct.
- `leads/route.test.ts` fakes both tables by matching SQL text. This verifies the route's logic (upsert, status claim, retry) but **not** that the real SQL runs in Postgres: the real `ON CONFLICT (report_id, LOWER(email))` needs a matching unique index, and the real column types are not exercised.
- The `leads` table definition is not in the repository (see `ARCHITECTURE.md`), so no test can check it.

The project owner reports that Neon is connected and that reports, leads and email delivery status are stored there, and that the `email_attempted_at` migration was applied. These are manual checks by the owner. I did not run tests against a real database and have no log or output of those checks, so they are not counted as automated test results.

## 14. Edge Cases

Covered by tests: zero, negative, decimal, infinite and absurdly large numbers; percentage boundaries 0, 100 and just outside; empty and over-limit workload lists; model from the wrong provider; unpriced and unverified prices; cache prefix exactly at and just below the provider minimum; sparse versus busy traffic; batch-only traffic; frontier-only workloads; boundary savings at $50 and $1,000; AI output with code fences, truncation or missing fields; oversized and non-JSON bodies; control characters and over-long text in lead fields; mixed-case email duplicates; the same email on a different report; HTML in a company name; corrupt or unavailable `localStorage`.

## 15. Error Handling

Tests assert that failures degrade safely: AI intake errors leave the form unchanged; database failures return generic 503 messages with no credentials; Resend failures keep the lead and allow a retry; missing email configuration does not call Resend; invalid stored rows are not shown; a database failure on read is not turned into "not found".

## 16. Test Execution Commands

```bash
npm test               # vitest run (all 13 files)
npx vitest run --reporter=verbose
npx vitest run src/lib/engine          # a folder
npx vitest run src/app/api/leads/route.test.ts   # one file
npm run lint           # eslint
npm run typecheck      # tsc --noEmit
npm run build          # next build
```

CI (`.github/workflows/ci.yml`) runs:
`npm ci`, `npm run lint`, `npx next typegen`,
`npm run typecheck`, `npm test`, and `npm run build`.

It triggers on push to `main` and on pull requests to `main`.

## 17. Latest Verified Results

On 2026-12-21, the project owner ran the following checks locally:

| Check | Result |
| --- | --- |
| `npm test` | 13 test files passed; 234 tests passed |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |

An earlier test run experienced one timeout. The affected test passed
when run separately, and the complete test suite passed on rerun.

GitHub Actions has not yet been verified. Local results do not
confirm that the remote CI workflow passed.

## 18. Known Testing Limitations

- No component, browser or end-to-end tests in the repository. (During development I ran manual browser checks against a local fake database; those scripts are not part of the project.)
- No automated real-service tests: Neon, Resend and Anthropic are all mocked. The owner reports one manual end-to-end email test: a real report email sent from `reports@tokenwise.mmathreads.com` (verified in Resend) and received. I did not see it, and it covers one recipient only, so delivery to other mailboxes is untested.
- The `/r/[id]` page, `not-found`, metadata and the Open Graph image are untested by Vitest.
- The leads fake database matches SQL text with `startsWith` / `includes`; a change to the SQL wording will break the fake even if the SQL is correct, and the fake cannot prove the SQL is valid Postgres.
- The "accuracy" tests check rules and arithmetic against the catalogue, not against actual provider invoices. Routing and caching hit-rate figures are planning assumptions.
- The rate limit and budget tests test a per-process store; they say nothing about behaviour across serverless instances.
- No coverage report has been generated, so no coverage percentage is claimed.
- No Lighthouse, accessibility, performance or load testing has been done.
- Tests of the intake route use a mocked `fetch`; the real prompt has not been evaluated against a set of real descriptions.

## 19. Recommended Future Tests

1. Integration tests against a disposable Neon branch or local Postgres, using the real migration, covering the leads upsert and the status claim under concurrent requests.
2. A test that fails if the repository has no migration file for `reports` and `leads`.
3. Tests that no log call in any route contains an email address (generalise the existing check to all code paths).
4. Playwright end-to-end: analyze, save, open the shared link, submit the lead form, with the database and Resend faked at the network edge.
5. Tests for `/r/[id]` (found, unknown id, database error) and for the Open Graph image route.
6. React component tests for the form, the lead form states and the Meterline call to action.
7. Tests for shared rate limiting once a shared store exists.
8. A catalogue freshness test or script that warns when `checkedOn` is older than a chosen number of days.
9. A coverage run in CI, reported as measured numbers only.
