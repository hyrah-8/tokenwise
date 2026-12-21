# Tokenwise: LLM Cost Optimizer

Tokenwise is a free web app that shows developers and small engineering teams what they spend on LLM APIs today and how much a cheaper model, prompt caching, batch pricing or routing could save. A visitor describes their workloads (in plain English or with a form), gets an instant, deterministic cost report, and can share it as a public link or have it emailed to them. It was built for the Meterline "LLM Cost Optimizer" web development internship assignment (Round 1).

- **Live application:** TODO: add the verified deployed URL. No deployment URL exists in the repository and none is claimed here.
- **Repository:** https://github.com/hyrah-8/tokenwise
- **Demo video:** TODO: add a public video URL (see [Demo video](#demo-video)).

## Contents

1. [The problem and who it is for](#1-the-problem-and-who-it-is-for)
2. [Features](#2-features)
3. [Technology stack](#3-technology-stack)
4. [Architecture overview](#4-architecture-overview)
5. [Screenshots](#5-screenshots)
6. [Demo video](#demo-video)
7. [Quick start](#7-quick-start)
8. [Environment variables](#8-environment-variables)
9. [Deployment](#9-deployment)
10. [Decisions and engineering trade-offs](#10-decisions-and-engineering-trade-offs)
11. [Known limitations](#11-known-limitations)
12. [Project documentation](#12-project-documentation)

## 1. The problem and who it is for

LLM API bills grow quickly and are hard to reason about: prices differ by an order of magnitude between a provider's flagship and small models, repeated prompt prefixes can often be cached at a discount, and work that can wait up to 24 hours can often be sent through a cheaper batch API. Most teams do not know which of these levers they are missing.

**Target users:** developers, engineering leads and founders who pay for LLM APIs (for example a startup running a support bot plus a nightly tagging job) and want a defensible estimate before they change models.

**Value proposition:** an estimate built from published list prices by deterministic code, with the assumptions shown, that says so honestly when there is little to save. The estimates are planning figures, not guarantees.

## 2. Features

Everything listed here exists in the source code. "Tested" means automated tests exist (see [TESTS.md](TESTS.md)); it does not mean the feature was tested in production.

| Feature | Status | Where |
| --- | --- | --- |
| Workload analyzer with several workload lines (up to 10) | Implemented | `src/components/analyzer/Analyzer.tsx`, `src/lib/workload/ops.ts` |
| Nine inputs per line: provider, model, requests per month, input tokens, output tokens, task type, quality requirement, repeated-prefix share, batch-eligible share | Implemented | `WorkloadCard.tsx` |
| Manual entry | Implemented | `WorkloadCard.tsx` |
| AI plain-English intake with schema validation, inferred-value markers and manual fallback | Implemented | `src/app/api/intake`, `src/lib/intake` |
| Input validation with specific messages | Implemented, tested | `src/lib/workload/validate.ts` |
| Form state persists across reloads (`localStorage`) | Implemented, tested | `src/lib/workload/storage.ts` |
| Model catalogue: 6 providers, flagship/mid/small, official sources and dates | Implemented, tested | `src/lib/catalog` |
| Deterministic cost engine: downgrade, routing, prompt caching, batch pricing, Meterline 20% committed discount | Implemented, tested | `src/lib/engine` |
| Results page: headline numbers, per-line breakdown with explanation, up to three options per line, lever contribution bars, assumptions | Implemented | `CostReport.tsx` |
| Honest outcomes: "already efficient" under 5% genuine savings; Meterline discount shown separately from genuine savings | Implemented, tested | `analyze.ts` |
| Public shareable report at `/r/[id]` (no email or company), Open Graph image, Twitter card tags | Implemented, tested (API and repository only) | `src/app/r`, `src/lib/reports.ts` |
| Report and lead persistence in Neon Postgres (reports, leads, email delivery status) | Implemented; automated tests use mocks. The owner reports that Neon is connected and stores reports and leads and tracks email status; I have no direct access to the database | `src/lib/reports.ts`, `src/app/api/leads/route.ts` |
| Lead capture (email required; company, role optional; monthly spend band) after the report is saved | Implemented, tested | `LeadCaptureForm.tsx`, `/api/leads` |
| Report email through Resend with a link to the public report | Implemented; automated tests use a mocked client. The owner reports a successful real test email sent from `reports@tokenwise.mmathreads.com` (verified domain) and received | `src/lib/email/report-email.ts` |
| Meterline call to action when genuine savings reach $1,000/month | Implemented, tested (email text) | `MeterlineCta.tsx` |
| Abuse protection: per-IP rate limits, body-size limits, honeypot, $2/day LLM budget | Implemented; counters are in memory (see limitations) | `src/lib/intake/guard.ts`, route handlers |
| Continuous integration (lint, type-check, test, production build) | Workflow includes these steps; GitHub Actions run not yet verified | `.github/workflows/ci.yml` |

**Not implemented:** the assignment's "tell me when prices drop for my stack" signup for small-savings users; any bonus feature (live spot-check, usage CSV import, price-change alerts, embeddable widget); Together AI in the catalogue; analytics or tracking; authentication.

## 3. Technology stack

| Technology | Version (from `package.json`) | Why it is used |
| --- | --- | --- |
| Next.js (App Router, Turbopack) | 16.5.3 | One project for pages, API routes and server-rendered public reports; Open Graph image generation is built in |
| React | 19.3.1 | UI components |
| TypeScript | 5 | Shared types between the engine, API and UI |
| Tailwind CSS | 4.3.3 | Utility styling without a component template |
| Zod | 4.6.7 | One validation style for request bodies, AI output and stored rows |
| Neon serverless Postgres (`@neondatabase/serverless`) | 1.2.2 | Real hosted Postgres reachable over HTTP, suited to serverless functions |
| Resend | 6.50.0 | Transactional email |
| Anthropic Messages API (via `fetch`) | model `claude-haiku-5-5` | Cheap model for the one extraction task |
| Vitest | 5.1.2 | Fast unit and route-handler tests |
| ESLint | 10 | Linting |
| Geist font | 1.10.0 | Typography |

## 4. Architecture overview

```mermaid
flowchart LR
  U[Visitor] --> A["/analyze (React)"]
  A -- optional text --> I["POST /api/intake"]
  I --> L[Anthropic API]
  A -- validated workloads --> E[Cost engine]
  E --> R[Report on screen]
  R -- save --> P["POST /api/reports"]
  P --> N[(Neon Postgres)]
  P --> S["/r/[id] public page + OG image"]
  R -- email --> D["POST /api/leads"]
  D --> N
  D --> M[Resend]
```

1. The browser holds the form state and runs the same engine to show the report instantly.
2. Optional AI intake runs on the server only and is validated before it reaches the form.
3. Saving a report sends only workload inputs. The server validates, recalculates and stores a snapshot.
4. The lead form sends the report id and an email; the server emails a link and stores the lead in a separate table.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the data flow, API responsibilities, schema, security notes and the 10,000-reports-a-day discussion.

## 5. Screenshots

**No screenshots are included in the repository.** I have not created any; they must be taken from the running app. Save three or more files in `docs/screenshots/` (the folder does not exist yet) with these names, then replace this section with the images.

| Screen to capture | Filename | Suggested state |
| --- | --- | --- |
| Landing page (top of `/`) | `docs/screenshots/landing.png` | Hero and sample report visible, desktop width |
| Analyzer with AI intake filled in | `docs/screenshots/analyzer.png` | Text entered, extracted fields showing "Inferred" badges |
| Cost report | `docs/screenshots/report.png` | Headline numbers, lever bars and per-line breakdown |
| Public shared report `/r/[id]` | `docs/screenshots/shared-report.png` | Saved report opened in a private window |
| Link preview (optional) | `docs/screenshots/og-image.png` | The generated 1200x630 image from `/r/[id]/opengraph-image` |
| Mobile view (optional) | `docs/screenshots/mobile.png` | Report at about 390 px width |

When the files exist, embed them like this:

```md
![Landing page](docs/screenshots/landing.png)
```

## Demo video

TODO: record a short walkthrough (landing page, describing a workload, reviewing extracted fields, report, saving and opening the public link, email form). Upload it somewhere public and put the real URL here. No URL has been invented.

## 7. Quick start

Requirements: Node.js 22 (the version CI uses; Vitest 5 needs Node 22.12 or newer), npm, Git.

```bash
git clone https://github.com/hyrah-8/tokenwise.git
cd tokenwise
npm install
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
# edit .env.local (see the next section)
npm run dev                        # http://localhost:3000
```

The scripts below come from `package.json`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest, all tests once |

The analyzer and cost report work with **no environment variables**. Without `ANTHROPIC_API_KEY` the AI box reports that intake is unavailable and the manual form still works. Saving a report needs `DATABASE_URL`; emailing needs the Resend variables.

On a clean checkout `npm run typecheck` needs the route types Next.js generates; CI runs `npx next typegen` first. Running `npm run dev` or `npm run build` once also generates them.

### Database setup

Create the `reports` and `leads` tables in your Neon database; reconstructed definitions are in [ARCHITECTURE.md](ARCHITECTURE.md#10-database-schema). The `leads` table also needs the `email_attempted_at` column (`ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_attempted_at TIMESTAMPTZ;`, quoted in the header of `src/app/api/leads/route.ts`); the owner reports this change was applied to their Neon database. The project snapshot I inspected contained no migration or schema file, so compare the definitions with the SQL in `src/lib/reports.ts` and `src/app/api/leads/route.ts`.

## 8. Environment variables

Values are never committed. Put them in `.env.local` (git-ignored) or in your host's environment settings.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | AI intake | Server only. Optional; the manual form works without it |
| `DATABASE_URL` | Saving reports, public pages, leads | Server only. Required for saving reports, public report pages and lead capture. |
| `RESEND_API_KEY` | Report email | Server only |
| `RESEND_FROM_EMAIL` | Report email | The sender address. The owner reports using `reports@tokenwise.mmathreads.com` on a domain verified in Resend. `onboarding@resend.dev` is Resend's shared test sender and generally only delivers to the account owner, so it is only suitable for local trials |
| `NEXT_PUBLIC_SITE_URL` | Links in emails and share cards | Your deployed origin. Required in production for email; falls back to localhost only outside production |
| `NEXT_PUBLIC_METERLINE_CONTACT_URL` | High-savings call to action | Optional. Only `https:` or `mailto:` accepted. If empty, no contact button is shown and no link is invented |

Only the two `NEXT_PUBLIC_` variables reach the browser; they are not secrets.

> **Security:** Keep real credentials only in `.env.local` and your hosting provider's environment settings. The committed `.env.example` must contain empty placeholders only. Never commit or share real API keys, database URLs or passwords. If a credential was previously committed, revoke or rotate it.

## 9. Deployment

Tokenwise is a standard Next.js 16 application and was designed for a serverless host such as Vercel. **No deployment has been verified by me and no live URL is claimed.**

1. Push the repository to GitHub.
2. Create a Neon project and the two tables (including `leads.email_attempted_at`); copy its connection string into `DATABASE_URL` on the host.
3. Import the repository into the host (Node 22), and set `ANTHROPIC_API_KEY`, `DATABASE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_SITE_URL` (the deployed origin) and, optionally, `NEXT_PUBLIC_METERLINE_CONTACT_URL`.
4. Verify a sending domain in Resend and use an address on it as `RESEND_FROM_EMAIL`. The owner reports this is done for `tokenwise.mmathreads.com`, with the DNS records Resend supplied added in Cloudflare and a test email received. This verifies the sender domain only; it is not a deployment URL, and set `NEXT_PUBLIC_SITE_URL` to wherever the app is actually hosted.
5. Set a hard spend limit on the Anthropic key in the Anthropic console as an independent backstop (the app's own $2/day cap is in memory; see limitations).
6. Deploy `main`, then check: landing page, AI intake, report, saving, the `/r/[id]` page, the link preview image, and one real email.
7. Put the deployed URL at the top of this file.

The assignment asks for Lighthouse mobile scores (Performance 85+, Accessibility 90+, Best Practices 90+) on the deployed URL. No Lighthouse run has been done, so no scores are reported here.

## 10. Decisions and engineering trade-offs

**1. Deterministic engine instead of an LLM for the maths**
- *Reason:* an engineer managing a budget needs numbers they can reproduce and audit.
- *Benefit:* same input gives the same report; every lever is unit-tested; no model cost or latency in the calculation.
- *Limitation:* the estimate is only as good as the catalogue and the assumptions (for example the 60/40 routing split), and quality tiers are a judgement, not a measurement.
- *Future:* validate the assumptions against real usage data.

**2. AI only for intake, with review and fallback**
- *Reason:* token counts are the hardest input for users; this is the one place an LLM clearly helps.
- *Benefit:* bad or missing AI output cannot affect any figure; inferred values are marked and the form still works with AI off.
- *Limitation:* extraction accuracy has not been measured against real descriptions.
- *Future:* an evaluation set of real descriptions and few-shot examples.

**3. Genuine savings kept separate from the Meterline 20% discount**
- *Reason:* a vendor discount should not inflate the headline or push a small-savings user into a sales call.
- *Benefit:* the "high savings" call to action and the "efficient" verdict use genuine savings only.
- *Limitation:* the headline number is smaller than a combined figure would be.
- *Future:* show both clearly in the shared report.

**4. Caching savings claimed only where the provider states the rules**
- *Reason:* an unstated minimum prefix or lifetime would make the saving a guess.
- *Benefit:* no unsupported claim; Anthropic and OpenAI rules are used, others are excluded with a reason.
- *Limitation:* Google, Mistral and DeepSeek show no caching saving even though they offer caching.
- *Future:* add those providers when lifetime and minimum rules are published.

**5. Saved reports are server-side snapshots**
- *Reason:* a public report must not depend on the browser's numbers and should not change when prices change.
- *Benefit:* the server recalculates, so no one can publish fabricated figures; old reports stay stable; the engine version and catalogue date are stored.
- *Limitation:* old reports can become stale; no expiry or deletion exists.
- *Future:* a retention policy and a "recalculate with today's prices" action.

**6. In-memory rate limiting and spend cap**
- *Reason:* no extra infrastructure for a first version.
- *Benefit:* simple, tested logic behind a small interface.
- *Limitation:* counters are per process, so on serverless they are best-effort; this matters for the $5/day requirement.
- *Future:* move the store to Redis, Vercel KV or a Neon table.

**7. Next.js Cache Components on the public report route**
- *Reason:* a fast static shell with the report streamed in.
- *Benefit:* quick first paint.
- *Limitation:* an unknown report id renders a not-found view with HTTP 200 (with `noindex`), while the image route returns 404.
- *Future:* revisit when route params can be handled without streaming.

## 11. Known limitations

- Rate limits and the daily LLM budget are per process and not shared between serverless instances.
- No migration or schema file was present in the project snapshot I inspected; the schema is documented from the code (confirm whether a migration file has since been committed).
- No deployment, screenshots, demo video, Lighthouse results or licence are in the repository.
- Together AI is not in the catalogue; DeepSeek has no mid tier; Groq's Llama model has no public price; some cache rules are unavailable (see [PRICING_SOURCES.md](PRICING_SOURCES.md)).
- Quality tiers are a judgement call; [MODEL_TIERS.md](MODEL_TIERS.md) states that the mapping is a product judgement and cites no benchmark, while the assignment asks for a benchmark, leaderboard or provider-documentation link for each placement.
- The "tell me when prices drop" signup and all bonus features are not built.
- No analytics or tracking exists in the code.
- No retry job for failed emails; the user retries by submitting again.
- Report pages have no expiry; anyone with a link can view them.
- Estimates use list prices and ignore long-context tiers, cache storage fees and volume discounts.
- The landing page FAQ says quality tiers are "grounded in public benchmarks" and that a price-drop alert is offered; neither is supported by the code today (see the audit notes in [LANDING_COPY.md](LANDING_COPY.md)).

## 12. Project documentation

| File | Contents |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, data flow, schema, security, scaling |
| [MODEL_TIERS.md](MODEL_TIERS.md) | Quality tiers and how the engine uses them |
| [PRICING_SOURCES.md](PRICING_SOURCES.md) | Every price, its source and check date |
| [PROMPTS.md](PROMPTS.md) | The AI intake prompt, schema and failure handling |
| [TESTS.md](TESTS.md) | Test inventory and results |
| [BUILD_LOG.md](BUILD_LOG.md) | Dated build history |
| [RETRO.md](RETRO.md) | Retrospective |
| [GTM.md](GTM.md), [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md), [METRICS.md](METRICS.md) | Business documents |
| [LANDING_COPY.md](LANDING_COPY.md) | Landing page copy |
| [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) | Customer interview template (interviews pending) |

### Testing status

On 2026-12-21, the project owner reported that all 13 test files and 234 tests passed, and that `npm run lint`, `npm run typecheck` and `npm run build` passed locally. An earlier run experienced one timeout; the affected test passed separately and the complete suite passed on rerun. These are local results, not a verified GitHub Actions run. Automated tests mock Neon and Resend; the real Neon connection and test email are owner-reported manual checks.
```bash
npm test && npm run typecheck && npm run lint && npm run build
```

## Licence

TODO: choose a licence before making the repository public. None is present today.
