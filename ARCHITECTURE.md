# Tokenwise Architecture

Tokenwise is an LLM cost optimizer: a visitor describes their LLM workloads, a deterministic engine calculates what they could save, and the result can be shared as a public link or emailed to them.

This document describes the code as it exists in the project. Where something is not built, it is labelled **Proposed** or listed under [Current Limitations](#23-current-limitations). Nothing here is a measured result; the project has no load tests, no production traffic data and no Lighthouse run.

How to read the labels:

- **Implemented**: present in the source and covered or exercised as noted.
- **Proposed**: a design for later, not in the code.

---

## 1. Project Overview

Tokenwise is a single Next.js application. It has:

- a marketing landing page (`/`),
- a workload analyzer (`/analyze`) with a manual form and an optional AI-assisted intake,
- a deterministic cost engine that produces a savings report,
- public, shareable report pages (`/r/[id]`) stored in Neon Postgres,
- an email lead-capture form that sends the report link through Resend.

Everything the user sees as a dollar figure comes from pure TypeScript code and a hand-verified price catalogue. The LLM is used for one thing only: turning a free-text description into form fields, which the user then reviews.

## 2. Product Goals

| Goal | How the code serves it |
| --- | --- |
| Honest savings numbers | Deterministic engine, official prices only, no invented savings, "efficient" outcome when there is little to save |
| Separate genuine savings from vendor discount | `optimizationSavings` (levers) is kept apart from `meterlineSavings` (the 20% committed-use discount) |
| Easy intake | Manual form, or free text parsed server-side by an LLM and validated with Zod |
| Shareable proof | Public report snapshot at `/r/[id]` with Open Graph image |
| Privacy | Public report data holds no email, company or IP; leads live in a separate table |
| Bounded cost and abuse | Server-side LLM spend cap, per-IP rate limits, body size limits |

## 3. System Architecture

The app is one deployable Next.js 16 project (App Router). There is no separate backend service.

- **Browser**: React client components hold the form state, call the engine locally to show the report instantly, and call the API routes to save a report, send an email or run AI intake.
- **Next.js server (route handlers and server components)**: validates input, recalculates results, talks to Neon, Resend and the Anthropic API. All secrets are read here from environment variables.
- **External services**: Neon (Postgres over HTTP), Anthropic Messages API (intake only), Resend (transactional email).

The same engine code runs in the browser (live report) and on the server (the saved snapshot). The server never trusts totals sent by the browser.

## 4. High-Level Architecture Diagram

```mermaid
flowchart LR
  subgraph Browser
    Form["Analyzer form (React client)"]
    Engine1["Cost engine (live preview)"]
    LS[("localStorage: tokenwise.analyzer")]
    Form --> Engine1
    Form <--> LS
  end

  subgraph Server["Next.js server"]
    Intake["POST /api/intake"]
    Reports["POST /api/reports"]
    Leads["POST /api/leads"]
    Page["/r/[id] page + OG image"]
    Engine2["Cost engine (authoritative)"]
    Guard["Rate limit + daily LLM budget (in-memory)"]
  end

  subgraph External
    Anthropic["Anthropic Messages API"]
    Neon[("Neon Postgres: reports, leads")]
    Resend["Resend email API"]
  end

  Form -- "free text" --> Intake
  Intake --> Guard
  Intake -- "server-side API key" --> Anthropic
  Form -- "workload inputs only" --> Reports
  Reports --> Guard
  Reports --> Engine2
  Reports -- "INSERT snapshot" --> Neon
  Form -- "reportId + email" --> Leads
  Leads --> Guard
  Leads -- "read snapshot, upsert lead" --> Neon
  Leads -- "report link email" --> Resend
  Page -- "SELECT snapshot" --> Neon
```

## 5. Technology Stack

Versions are taken from `package.json`.

| Layer | Technology | Why it is used |
| --- | --- | --- |
| Framework | Next.js 16.5.3 (App Router, Turbopack) with `cacheComponents` and `partialPrefetching` enabled in `next.config.ts` | One project for pages and API routes; server components for the public report |
| UI | React 19.3.1, Tailwind CSS 4.3.3 (`@tailwindcss/turbopack`), `geist` font | Component model and utility styling |
| Language | TypeScript 5 (strict typecheck via `tsc --noEmit`) | Shared types between engine, API and UI |
| Validation | Zod 4.6.7 | One schema style for request bodies, AI output and stored rows |
| Database | Neon serverless Postgres via `@neondatabase/serverless` 1.2.2 | HTTP-based driver suits serverless runtimes; no connection pool to manage |
| Email | Resend SDK 6.50.0 | Transactional email |
| LLM | Anthropic Messages API (called with `fetch`, no SDK) using the catalogue's `anthropic-small` model | Cheap model for a narrow extraction task |
| Tests | Vitest 5.1.2 (node environment) | Fast unit and route-handler tests |
| Lint | ESLint 10 with `eslint-config-next` | Static checks |
| CI | GitHub Actions (`.github/workflows/ci.yml`, Node 22) | Lint, type-check, tests and production build on push and PR to `main`; remote run not yet verified |

## 6. Frontend Architecture

**Implemented.** Source: `src/app`, `src/components`.

Routes (from the build output):

| Route | Type | Notes |
| --- | --- | --- |
| `/` | Static | Landing page: `Hero`, `SampleReport`, `Sections`, `Nav`, `Footer` in `components/landing` |
| `/analyze` | Static | Renders `Analyzer` |
| `/r/[id]` | Partial prerender | Public report page, data streamed inside `<Suspense>` |
| `/r/[id]/opengraph-image` | Dynamic | 1200x630 share image |

Analyzer components (`src/components/analyzer`):

- `Analyzer`: owns the list of workload drafts, validation display and the report.
- `WorkloadCard` and `Field`: one card per workload with the nine inputs.
- `IntakePanel`: free-text box that calls `/api/intake` and merges the result into the form, marking inferred values for review.
- `CostReport`: renders totals, per-workload lines, assumptions and notes. Props are `workloads`, an optional stored `report`, and `showShare`.
- `ShareReportButton`: saves the report through `/api/reports`, shows the link, and then renders `LeadCaptureForm` using the saved report id.
- `LeadCaptureForm`: email, optional company and role, required monthly-spend band, and a hidden honeypot field.
- `MeterlineCta`: shown only when the savings band is `high`; the button appears only if a contact URL is configured.

State handling: form drafts are saved to `localStorage` under the key `tokenwise.analyzer` (`src/lib/workload/storage.ts`). Stored data is validated on load; corrupt, outdated or unavailable storage is handled without throwing.

## 7. Backend Architecture

**Implemented.** There is no separate server. Backend logic lives in:

- Route handlers: `src/app/api/{intake,reports,leads}/route.ts`.
- Server-only libraries: `src/lib/reports.ts` (snapshot repository), `src/lib/db/index.ts` (Neon client), `src/lib/email/report-email.ts` (Resend), `src/lib/intake/*` (AI intake and spend guard).
- Server components: `src/app/r/[id]/page.tsx`, `layout.tsx`, `not-found.tsx`, `opengraph-image.tsx`.

`src/lib/reports.ts` imports the database module lazily (`await import("@/lib/db")`). Importing the file in tests or during `next build` therefore does not need `DATABASE_URL`. `src/lib/db/index.ts` itself throws if `DATABASE_URL` is not set.

## 8. API Routes and Responsibilities

All three routes are `POST` only and return JSON of the form `{ ok, ... }` or `{ ok: false, code, message }`.

### `POST /api/intake`

Turns a free-text description into draft workloads.

1. If `ANTHROPIC_API_KEY` is missing: 503 `ai_unavailable` with a message pointing to the manual form.
2. Parse body; description must be 15 to 1,000 characters (400 on failure).
3. `checkAndReserve(ip)`: per-IP limit of 5 per 10 minutes (429 `rate_limited`) and a $2/day cap (503 `budget_exhausted`).
4. Call the Anthropic Messages API with a 15 s timeout, `temperature: 0`, `max_tokens: 900`.
5. Parse and validate the reply (`parseIntakeText`). Failures become 502 with a friendly message; timeout is 504.
6. Spend is settled to the real token cost, or the worst-case reservation is kept if usage is unknown.

### `POST /api/reports`

Validates workload inputs, recalculates on the server, stores a public snapshot.

- Body limit 16 KB (413). Per-IP limit 10 per 10 minutes (429 with `Retry-After`).
- `z.strictObject`: unknown keys (for example `email` or `totals`) are rejected with 400.
- At most 10 workloads. Ranges are checked by the shared `validateAll` (422 for invalid workloads, naming which one).
- `analyzeWorkloads` runs on the server; the browser's numbers are never read.
- Insert failure returns 503 with a generic message. Success returns 201 `{ ok, id, url }`.

### `POST /api/leads`

Stores a lead and emails the report link. Order of checks:

1. Per-IP limit: 5 per 10 minutes (429 with `Retry-After`).
2. Body limit 4 KB (413); JSON parse (400).
3. Strict schema: `reportId` (must be a v4 UUID), `email` (trimmed, lower-cased, max 254, valid), optional `company` and `role` (max 100, no control characters), `monthlySpendBand` from a fixed list, `website` honeypot.
4. If the honeypot is filled, a fake success is returned and nothing is stored or sent.
5. `getReport(reportId)`: 503 on database error, 404 if the report does not exist.
6. Per-report limit: 10 per hour (429).
7. Upsert the lead (see [Database Schema](#10-database-schema)). If already `sent`, answer `already_sent`.
8. Atomically claim the send (`pending` or `failed`, or `sending` older than 2 minutes). If not claimed, answer `in_progress`.
9. Send the email using the numbers from the stored snapshot. On failure: status `failed`, 502 `email_failed`. On success: status `sent`, `{ ok: true, status: "sent" }`.

### Public pages

`GET /r/[id]` and `GET /r/[id]/opengraph-image` read a snapshot by id. They are not JSON API routes.

## 9. Database Architecture

**Implemented.** Neon Postgres, accessed over HTTP with the tagged-template `sql` function. Every query is parameterised through the template tag; no string concatenation of user input.

```mermaid
erDiagram
  REPORTS ||--o{ LEADS : "report_id"
  REPORTS {
    text id PK
    timestamptz created_at
    text engine_version
    text catalog_checked_on
    jsonb workloads
    jsonb result
    numeric headline_monthly_savings
  }
  LEADS {
    uuid id PK
    text report_id
    text email
    text company
    text role
    text monthly_spend_band
    text email_status
    timestamptz email_attempted_at
    timestamptz created_at
  }
```

The two tables are intentionally separate: the public `reports` table contains no personal data.

## 10. Database Schema

**Important:** the project snapshot I inspected had no migrations folder or `schema.sql`. The owner reports the tables exist in their Neon database, including the later `email_attempted_at` column on `leads`; I have no direct access to that database. The definitions below are **reconstructed from the SQL used in the code and tests**, not copied from a migration file. Column types for `leads` are inferred and should be checked against the real database.

`reports` (columns used by `saveReport` and `getReport`; types and index as described when the feature was built):

```sql
CREATE TABLE IF NOT EXISTS reports (
  id                        TEXT PRIMARY KEY,          -- crypto.randomUUID() (v4)
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  engine_version            TEXT NOT NULL,
  catalog_checked_on        TEXT NOT NULL,
  workloads                 JSONB NOT NULL,
  result                    JSONB NOT NULL,
  headline_monthly_savings  NUMERIC NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_created_at_idx ON reports (created_at DESC);
```

`leads` (reconstructed; the code references these columns and a unique index on `(report_id, LOWER(email))`, which `ON CONFLICT (report_id, LOWER(email))` requires):

```sql
CREATE TABLE IF NOT EXISTS leads (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id           TEXT NOT NULL,
  email               TEXT NOT NULL,
  company             TEXT,
  role                TEXT,
  monthly_spend_band  TEXT NOT NULL,
  email_status        TEXT NOT NULL DEFAULT 'pending',  -- pending | sending | sent | failed
  email_attempted_at  TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS leads_report_email_idx ON leads (report_id, LOWER(email));
```

The header comment of `src/app/api/leads/route.ts` states that `email_attempted_at` was added with `ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_attempted_at TIMESTAMPTZ;`. The owner reports this migration was applied. The column is what lets a stuck `sending` lead be reclaimed after 2 minutes, so the lead route needs it to exist. Whether `leads.report_id` has a foreign key to `reports.id` is not visible in the code.

A snapshot stores only the whitelisted workload fields (`publicWorkload`) and the calculated report. Stored rows are re-validated with a Zod schema on read; a row with an unexpected shape is treated as "not found" rather than shown.

## 11. AI Intake Architecture

**Implemented.** Files: `src/lib/intake/{client,guard,parse,prompt,schema}.ts`, `src/app/api/intake/route.ts`, `PROMPTS.md`.

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser (IntakePanel)
  participant S as POST /api/intake
  participant G as Guard (rate limit + budget)
  participant A as Anthropic API
  U->>B: Describe workloads in text
  B->>S: { description }
  S->>G: checkAndReserve(ip)
  G-->>S: allowed (reserve worst-case cost)
  S->>A: system prompt + description (server-side key)
  A-->>S: JSON text
  S->>S: parseIntakeText (Zod)
  S-->>B: workloads + inferred-field labels
  B->>U: Pre-filled form, inferred values flagged for review
```

Design points:

- The system prompt is stored in `PROMPTS.md`; a test checks the file contains the exact prompt used in code.
- The model's JSON is validated with Zod. Unknown numbers are left blank and marked; unknown percentages default to 0 and are flagged; the model never chooses a price. Provider and tier are mapped onto the catalogue.
- Any failure (no key, rate limit, budget, upstream error, timeout, invalid JSON) leaves the form untouched and tells the user to use the manual form, which gives identical results.
- Spend guard: reserve a worst-case cost before each call, settle to actual usage afterwards. The cap is `DAILY_BUDGET_USD = 2`, deliberately below the assignment's $5/day limit. The call price is derived from the catalogue, not hard-coded.

## 12. Deterministic Cost Engine

**Implemented.** Files: `src/lib/engine/{analyze,caching,config,format,pricing,types,index}.ts`. Pure functions; the same input always gives the same report (tested).

Cost is built in stages for each workload:

```mermaid
flowchart TD
  S0["s0: current list-price cost"] --> S1["s1: model downgrade OR smart routing (never both)"]
  S1 --> S2["s2: prompt caching (only where the provider states the rules)"]
  S2 --> S3["s3: batch pricing (batch-eligible share only)"]
  S3 --> S4["s4: Meterline committed discount, 20%, shown separately"]
```

Defaults from `config.ts`: scope `same_provider`, routing easy share 60%, cache-hit ceiling 90%, committed discount 20%, band thresholds $1,000 (high) and $50 (low), "efficient" threshold 5%.

Key behaviours:

- Genuine savings (`optimizationSavings`) are the sum of the first three levers. The Meterline discount is reported as `meterlineSavings`, so the headline cannot be inflated by it.
- The savings band (`low`, `medium`, `high`) uses genuine savings only.
- A workload or portfolio with less than 5% genuine savings is flagged `efficient` and explained honestly.
- Every line carries a one-sentence explanation built from its real figures. Reports list their assumptions, and routing includes a sensitivity note.
- A model with no published price throws `UnpricedModelError`; the API turns that into a validation error.
- Lever savings add up exactly to total savings (tested for every model and setting).

## 13. Model Catalogue Architecture

**Implemented.** Files: `src/lib/catalog/{models,types,index,cache-rules}.ts`, `PRICING_SOURCES.md`, `MODEL_TIERS.md`.

- Six providers, three tiers each (small, mid, flagship). Every model has an official source URL and a `checkedOn` date.
- Missing prices are `null`, never `0`. Models without a price are never costed and never suggested as a downgrade target.
- A price flagged `unverified` is ignored by the engine and mentioned in the report.
- `cache-rules.ts` allows a caching saving only where the provider states a minimum prefix, a lifetime and a cache price. Providers without such stated rules get no caching claim.
- `catalogCheckedOn()` stamps each saved report with the oldest `checkedOn` date among priced models.

Tier choices and the quality mapping are explained in `MODEL_TIERS.md`. The mapping is a judgement call, not a benchmark.

## 14. Cost Optimization Workflow

1. The user enters workloads (manual form or AI intake) and the form is saved to `localStorage`.
2. `validateAll` checks every field (integers, ranges, provider/model match, priced model).
3. `analyzeWorkloads` produces the report; `CostReport` shows it immediately in the browser.
4. Optionally the user saves the report, which sends only the workload inputs to `POST /api/reports`.
5. The server validates again, recalculates with the same engine, and stores the snapshot.

## 15. Report Generation and Persistence

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as POST /api/reports
  participant E as analyzeWorkloads
  participant N as Neon
  B->>R: { workloads } (inputs only)
  R->>R: size, rate limit, strict schema, validateAll
  R->>E: recalculate on the server
  E-->>R: report
  R->>N: INSERT reports (id, engine_version, catalog_checked_on, workloads, result, headline)
  N-->>R: ok
  R-->>B: 201 { ok, id, url }
```

The stored snapshot records `engine_version` (currently `2026-12-20.1`, a constant in `src/lib/reports.ts` that must be bumped by hand when calculations change) and the catalogue date. Later price or engine changes do not alter an already saved report.

## 16. Public Report Sharing

**Implemented.** `/r/[id]`:

- The id is a random v4 UUID (122 random bits); it is checked against a regex before any query.
- The page reads route params inside `<Suspense>`, as Next.js Cache Components require. A consequence: an unknown id renders the not-found view **after streaming has started, so the HTTP status is 200**. The page sets `noindex, nofollow` robots metadata, so it should not be indexed.
- `opengraph-image.tsx` renders a 1200x630 PNG with `ImageResponse`. For an unknown id it returns a 404 image; if the database is unavailable it returns a 503 fallback image.
- The page sets Open Graph and Twitter card metadata.
- The page shows the stored snapshot through `CostReport` with `showShare={false}`.

Anyone with the link can view the report. Reports are not listed anywhere and have no expiry or delete function (see limitations).

## 17. Email Delivery Architecture

**Implemented.** Files: `src/app/api/leads/route.ts`, `src/lib/email/report-email.ts`, `src/lib/leads.ts`, `src/lib/contact.ts`.

```mermaid
stateDiagram-v2
  [*] --> pending: lead inserted
  pending --> sending: atomic claim
  failed --> sending: atomic claim (retry on resubmit)
  sending --> sent: Resend accepted
  sending --> failed: Resend error or throw
  sending --> sending: claim again only if older than 2 minutes
  sent --> [*]
```

- **Transactional only.** One email containing the report link. The email footer states the address is not added to any marketing list, and the form says the same. There is no newsletter or automatic subscription in the code.
- **Content.** Subject "Your Tokenwise LLM cost report", a table of spend today, optimised spend, monthly and annual savings, the public link, and an estimates disclaimer. Numbers come from the stored snapshot, not from the browser. The text splits genuine savings from Meterline's discount, or says the setup is already efficient. Company name is HTML-escaped. A plain-text version is also sent.
- **Meterline invitation.** Shown in the email and as `MeterlineCta` only when the band is `high` and `NEXT_PUBLIC_METERLINE_CONTACT_URL` is set to an `https:` or `mailto:` URL. No booking link is invented.
- **Idempotency.** One lead per (report, lower-cased email). Re-submitting does not send a second email once `sent`. Two simultaneous submissions cannot both claim the send.
- **Retries.** There is no background job. A failed or stale-`sending` lead is retried when the user submits again.
- **Configuration.** Needs `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `NEXT_PUBLIC_SITE_URL`. If email is not configured the route fails safely with 502 and does not call Resend. In production a missing `NEXT_PUBLIC_SITE_URL` is an error; outside production it falls back to localhost.
- **Sender and domain (owner-reported).** The sending domain `tokenwise.mmathreads.com` was verified in Resend, using the DNS records Resend supplied, added in Cloudflare. The sender is `reports@tokenwise.mmathreads.com`, set through `RESEND_FROM_EMAIL`. A real test email was sent and received by the owner. Resend's shared sender `onboarding@resend.dev` (the earlier `.env.example` default) generally delivers only to the account owner, so it is not suitable for real visitors. I have no access to Resend or Cloudflare and did not check any of this; only one manual test email is reported, so delivery to other mailboxes (spam placement, bounces) has not been measured, and I have not checked which DNS record types were added or whether a DMARC policy exists. Database state for a lead (`sent`, `failed`) records Resend accepting or rejecting the send, not that the recipient received it.

## 18. Security Considerations

Implemented controls:

| Concern | Control |
| --- | --- |
| Secrets | Anthropic, Resend and database credentials are read only in server code from environment variables. The only `NEXT_PUBLIC_` variables are the site URL and the contact URL. `.env*` is git-ignored except `.env.example` |
| LLM spend | Per-IP limit, worst-case reservation, $2/day cap |
| Untrusted input | Zod `strictObject`, body size limits, range validation, control-character rejection |
| Never trusting the browser | Server recalculates every report and sends email from the stored snapshot |
| SQL injection | Parameterised tagged-template queries only |
| Public data privacy | `reports` holds only whitelisted workload fields and the calculated report; tests check no personal keys can be stored or returned |
| Email injection / XSS | Company name HTML-escaped; subject and sender are fixed |
| Information leakage | Generic client error messages; DB and API error details are not returned |
| Bots | Honeypot field on the lead form |
| Unguessable links | v4 UUID report ids |
| Outbound links | Contact URL accepted only as `https:` or `mailto:` |

Known weaknesses (do not treat these as solved):

- **In-memory rate limiting.** All limits and the daily LLM budget are stored in process memory. On serverless, each instance has its own counters, so the $2/day cap and the rate limits are best-effort, not guaranteed. The guard's own comments say a shared store is needed before launch. This matters because the assignment requires that a visitor cannot spend more than $5/day.
- **Email address in logs (historical snapshot finding).** An earlier supplied snapshot logged the Resend error `message`, which can contain a recipient address, and its privacy test failed. The project owner later reported that all 234 tests passed locally on 2026-12-21. The current source was not independently re-audited here, so treat the earlier finding as historical rather than a confirmed current defect.
- **Credential hygiene.** The project owner confirmed that the current `.env.example` contains empty placeholders. Keep real credentials only in `.env.local` and the hosting provider's environment settings. If an earlier credential was committed, revoke or rotate it and review Git history.
- No CAPTCHA, no authentication, no CSRF token (the routes accept JSON from any origin that can reach them; there is no cookie-based session to protect).
- No security headers (CSP etc.) are configured in `next.config.ts`.

## 19. Error Handling and Fallbacks

| Failure | Behaviour |
| --- | --- |
| No Anthropic key, rate limit, budget exhausted, upstream error, timeout, bad JSON | Intake returns a coded error; the form is unchanged; manual form still works |
| Invalid workload input | 400/422 with a message naming the workload |
| Neon unreachable on save | 503 generic message; nothing is claimed as saved |
| Neon unreachable on view | `getReport` throws instead of returning null, so the page does not show a false "not found". The page has no custom error UI, so Next.js default error handling applies (no `error.tsx` exists). The page's metadata falls back to generic tags and the OG image returns a 503 fallback image |
| Stored row has an unexpected shape | Treated as not found |
| Resend failure | Lead is kept, marked `failed`, 502 returned, user can retry |
| Email not configured | Fails safely, Resend is not called |
| `localStorage` unavailable, full or corrupt | Handled without throwing; corrupt data is cleared |
| Model with no price | Never costed; validation rejects it |

## 20. Performance Considerations

- The engine is a pure in-memory calculation over at most 10 workloads and a small catalogue. I did not benchmark it.
- The landing page and analyzer are statically prerendered (from the build output).
- Neon is queried over HTTP, so there is no connection pool, but each query is a network round trip. Report lookups are by primary key; the `reports.created_at` index is for time-ordered queries.
- The database module is lazily imported so routes that do not touch the database do not load it.
- The Open Graph image is generated on demand per request. No caching strategy for it has been configured or measured.
- No Lighthouse, Web Vitals or load-test results exist for this project.

## 21. Scalability: Architecture for 10,000 Reports per Day

**This section is a Proposed design, not something that has been built or tested.**

Rough arithmetic: 10,000 reports per day is about 0.12 writes per second on average. Even a 10x peak is around 1 to 2 writes per second. A single Neon Postgres instance handles this volume comfortably in principle; the code paths per report are one insert and later one select by primary key. Storage: each snapshot is a few kilobytes of JSON (a 10-workload request is about 3 KB, plus the report), so roughly tens of megabytes per day at most. These are estimates, not measurements.

The real obstacles are in the current implementation, not the database:

| Area | Today | Proposed for 10,000/day |
| --- | --- | --- |
| Rate limiting and LLM budget | Per-process memory; counters reset on restart and are not shared between instances | Move to a shared store (Redis/Upstash/Vercel KV, or a Neon table) with the same `UsageStore` interface |
| Report writes | Direct insert per request | Fine as is; add a unique-violation retry on id collision (practically never) |
| Report reads and OG images | Rendered on every request | Cache by report id (reports are immutable snapshots), CDN in front of `/r/[id]` and the OG image |
| Email | Sent inline in the request | Queue (for example Resend plus a job queue) with retry and backoff; keep the existing `status` column as the state machine |
| Data growth | No expiry | Retention policy; archive or delete old reports and leads |
| Abuse | IP limits only | CAPTCHA or proof-of-work on save and lead endpoints |
| Observability | `console.error` of error names | Structured logs, error tracking, alerts on 5xx and email failures |
| Schema | Applied by hand | Versioned migrations |

## 22. Technical Trade-offs

- **Deterministic engine instead of asking an LLM for savings.** Gains reproducibility and auditability; costs flexibility. Estimates are only as good as the catalogue and the stated assumptions.
- **LLM only for intake.** Limits risk and spend; AI output is validated and flagged for human review.
- **Server recalculation on save.** A little extra compute; prevents anyone from publishing fabricated numbers under Tokenwise's name.
- **Snapshots instead of recomputing on view.** Old reports stay stable when prices change; they can become out of date, which is why `engine_version` and `catalog_checked_on` are stored.
- **Neon HTTP driver.** Simple and serverless-friendly; each query is an HTTP call and there are no multi-statement transactions in the current code.
- **In-memory rate limiting.** No extra infrastructure; not reliable across instances.
- **Cache Components with Suspense on `/r/[id]`.** Fast static shell; unknown ids return HTTP 200 with a not-found view (with `noindex`).
- **Genuine savings kept apart from the Meterline discount.** More honest, and a smaller headline number.
- **Separate `leads` table.** Keeps personal data out of public reports at the cost of a second table to manage.
- **Hand-verified catalogue.** Prices are traceable to official pages; the catalogue needs manual maintenance and has no automatic price-change detection.

## 23. Current Limitations

- Rate limits and the LLM daily budget are process-local (see section 18).
- No migration file was present in the snapshot I inspected, so the database schema may not be reproducible from the repository. The owner reports that the `email_attempted_at` migration was applied in Neon; that does not establish that a versioned migration file is committed.
- Neon storage of reports and leads, and email-status tracking, were verified by the project owner; I verified route behaviour with mocks and a local fake store only.
- No retry job for failed emails; retries happen only when the user submits the form again.
- A verified sending domain is reported as set up (`reports@tokenwise.mmathreads.com`), but only one real test email is reported. Delivery to other recipients and mailboxes has not been tested.
- Unknown report ids return HTTP 200 with a not-found view (the OG image route returns 404).
- No report expiry or deletion; anyone with a link can view it.
- No authentication or admin interface for leads.
- Catalogue gaps: some models have no published price (not costed); Google, Mistral and DeepSeek cache rules are unverified (no caching claim); Groq has no cache price.
- Routing savings depend on a 60/40 easy/hard split that is a planning assumption, not a measurement.
- No Lighthouse, accessibility audit, load test or production deployment evidence.

## 24. Future Improvements

All **Proposed**:

1. Commit versioned SQL migrations for `reports` and `leads`.
2. Replace in-memory limiters with a shared store; apply to intake, reports and leads.
3. Add a delivery-failure retry job (the sending domain is reported as already verified); consider Resend delivery webhooks to record bounces.
4. Stop logging provider error messages; log error name and status code only.
5. Cache report pages and OG images by id.
6. Add CAPTCHA or similar to the save and lead endpoints; add security headers.
7. Add a retention policy and a way to delete a report or a lead.
8. Add price-change monitoring for the catalogue.
9. Add component tests and an end-to-end test suite that run in CI.
10. Collect real usage data to replace the planning assumptions (routing split) where possible.
