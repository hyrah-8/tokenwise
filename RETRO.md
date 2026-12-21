# RETRO

> **How to read this file.** The first section answers the five questions the Meterline assignment asks. The second section answers the five reflection questions from the documentation task. The technical facts come from the code, tests and project record. The wording is a draft written in the first person from that record. **Edit anything that does not match your own experience**, and fill in the parts marked **TO COMPLETE**, which only you can answer. Nothing here describes a conversation or event that is not in the project record.

---

# Part 1: The assignment's five questions

## 1. The hardest bug, and how I found it

The hardest problem was the public report page, `/r/[id]`. The app uses Next.js 16 Cache Components, and a page that reads its route params outside a `<Suspense>` boundary fails the build, because params are runtime data. I wrapped the data read in `Suspense`, and that worked, but it created a second problem: when a visitor opens an unknown report id, `notFound()` runs after the response has started streaming, so the HTTP status is 200, not 404. For a public, shareable URL that is the wrong signal.

I suspected the streaming boundary was the cause. I tried to avoid it with `generateStaticParams`, hoping the route could be resolved at build time. That did not work: the build reported `NEXT_STATIC_GEN_BAILOUT`, and the status was still 200. I reverted that experiment and went back to the Suspense version.

What worked was reducing the damage instead of forcing a 404. The not-found view sets `noindex, nofollow` robots metadata so search engines will not index it, and the Open Graph image route, which is a normal route handler, returns a real 404 image for unknown ids. I wrote this down as a known limitation instead of hiding it.

I found the status behaviour by running the app against a local fake database and requesting an unknown id directly, not by reading the code. The lesson was to check the real HTTP response of a feature rather than assume a framework call does what its name says.

## 2. A decision I reversed

I reversed how the Meterline 20% committed-capacity discount was reported. In the first version of the cost engine the discount was folded into the headline savings, and the savings band (low, medium, high) was computed from that total. When I audited the results page against the assignment, I saw two problems. First, the "high savings, offer a Meterline call" trigger and the "already efficient" message could be set off by the discount alone, which would invent savings for a user whose setup could not improve. The assignment says not to invent savings. Second, the headline looked larger than the genuine optimisation work justified.

I changed the engine so that `optimizationSavings` (downgrade or routing, caching, batch) and `meterlineSavings` are kept separate. The band and the "efficient" verdict, which uses a 5% threshold, are calculated from genuine savings only. The discount is applied last and shown separately. I added regression tests, for example one proving that a workload that cannot improve shows zero genuine savings and only the 20% discount, and one proving the band is never `high` from the discount alone.

Several existing tests had to change because the new caching rules were stricter. For example, four of them used a 500-token repeated prefix, which is below Anthropic's stated 512-token minimum for caching. I raised their inputs and recalculated the expected numbers instead of loosening the rule. No tests were deleted.

## 3. How the intake prompt evolved

The final prompt is in [PROMPTS.md](PROMPTS.md) and is checked against the code by a test. What the repository can show is the reasoning behind its structure. Every extracted field carries a `source` of `stated`, `inferred` or `unknown`, because the assignment forbids silently inventing volumes. A "nightly job that tags 200,000 tickets" is a per-night figure, so the prompt tells the model to convert to monthly requests only when the arithmetic is clear and to mark the result `inferred`, taking a month as 30 days. The user's text is wrapped in tags and declared untrusted.

**TO COMPLETE (you must supply this):** the assignment asks for one input that broke an early version and how you fixed it. The repository holds only the final prompt, and PROMPTS.md states that the prompt had not been run against a live model when it was written. I do not know of an earlier version and have not invented one. Please add:

- The exact input that produced a bad result.
- What the model returned and why that was wrong.
- The change you made to the prompt or the validation.
- The output after the fix.

If you have not yet run the prompt against a live model, do that first and record the real result.

## 4. How I used AI coding tools

I used Claude, working in a coding session on my project, for most of the implementation: the landing page, analyzer, catalogue structure, cost engine, public report sharing and tests, with me reviewing the output and copying files into the project. I also used it to read the assignment and to draft documentation.

I did not trust it with prices. Every price in the catalogue was read from an official provider page and recorded with a date in `PRICING_SOURCES.md`; where two official pages disagreed (the GPT-6.1 Terra cache-read price), the value is flagged `unverified` and the engine ignores it. I also did not accept a passing test as proof of correctness: the cost rules were checked by tests that state the expected numbers by hand.

One time the tool was wrong and a check caught it: the per-line explanation sentence produced text like "would take $120 off a further $120", which was nonsense. Unit tests had passed. It was caught when the finished report was viewed in a real browser, and it was fixed and covered by a test that checks the sentence uses the real figures. A second case: the first version of several caching tests used prefixes below the provider minimum, so the tests asserted savings the rules should not allow.

**TO COMPLETE:** list any other tools you used (for example an editor assistant or another chat tool) and anything you chose not to delegate.

## 5. Self-rating (1 to 10)

**TO COMPLETE. I cannot rate you, and this should be your honest judgement.** The assignment wants one sentence of reasoning for each score. Use the project record below as evidence if it helps.

| Dimension | Score (1 to 10) | One sentence of reasoning |
| --- | --- | --- |
| Discipline | [ ] | [for example: commits on four days, an honest list of known gaps, 234 tests; but the build log has no recorded hours] |
| Code quality | [ ] | [Your honest assessment of code quality, based on the latest test results and remaining limitations such as missing migrations and browser tests.] |
| Design sense | [ ] | [your judgement] |
| Problem-solving | [ ] | [your judgement] |
| Product thinking | [ ] | [for example: honest low-savings outcome; but no customer interviews yet] |

---

# Part 2: Additional reflection

## What was the hardest technical problem?

See question 1 above: serving a public report route under Next.js Cache Components while keeping unknown ids from looking like valid pages. A second hard problem was making the lever calculations honest. Caching only helps if the repeated prefix is long enough, the cache is still warm when the next request arrives, and the model you are caching on is the one you are recommending. Getting that right required modelling the chance the cache is warm from the request rate and the cache lifetime, capping the hit rate at 90%, ignoring batch traffic for cache warmth, and refusing to claim a saving where a provider does not publish the rules. Each of those rules has a test, because a wrong caching assumption is the easiest way for a cost tool to overstate savings. The solution was not clever; it was to make every assumption explicit, put it in the report's assumptions list, and test each boundary (a prefix exactly at the minimum, just below it, sparse traffic, busy traffic).

## What would I do differently if I restarted?

I would write the database schema as a committed migration file on the first day that anything touched the database. The `reports` and `leads` tables were applied by hand, so the repository cannot recreate its own database, and the documentation had to reconstruct the schema from SQL strings. I would also put the rate limiter and daily LLM budget behind a shared store from the start, because the in-memory version only works on a single running instance, and I would stage the work so that commits landed on every one of the assignment's days instead of bunching the last features on the last day. A smaller point: I would write the lead form's idempotency rules (one lead per report and email, an atomic claim before sending) before building the email template, because the duplicate-send cases shaped the whole route. Finally, I would record hours and short notes each day in the build log as I worked, since that information cannot be reconstructed afterwards. Doing so would also have made the retrospective less dependent on memory.

## What did I learn about reliable AI-powered products?

The most useful rule was to keep the AI out of anything that must be right. Here the model extracts fields and nothing else; the numbers come from deterministic code that can be unit-tested. Around that single call, most of the engineering is not about the model: a strict schema, per-field provenance (`stated`, `inferred`, `unknown`), a review step before any calculation, a timeout, a worst-case spend reservation before each call, and a manual path that gives the same result when AI is off. I also learned that tests with a mocked model only prove the plumbing. They do not tell me how often the real model extracts the right values, and I have not yet measured that. A reliable AI feature needs an evaluation set of real inputs, not only failure-mode tests. The same applies to prices: a model can be asked to extract a provider name, but it must never be asked what that provider charges. The catalogue, with a source and a date on every entry, is the right place for that fact, and a visible "checked on" date is part of being honest about how current it is.

## What technical debt or weaknesses remain?

- Rate limits and the daily LLM budget live in process memory, so on serverless they are best-effort. This matters for the assignment's $5/day rule.
- No migrations, and the `leads` table definition exists only as SQL inside a route.
- Email error handling has tests for preventing recipient addresses and API keys from appearing in selected error responses and logs. These checks do not cover every possible logging path.
- No component, browser or real-database tests.
- Quality tiers are a judgement without a benchmark cited for each placement.
- No analytics, no deployment, no Lighthouse run, no retention policy for reports or leads, and no retry job for failed emails. None of these is hidden: each is listed in README.md under known limitations. I rank them by risk to a real user: the privacy leak and the committed key first, because they can harm someone; the missing migrations and shared limiter next, because they block a reliable deployment; the missing tests and analytics last, because they slow learning but do not cause harm.

## What would I prioritise in the next two weeks?


1. Week 1, first days: verify that the previously exposed Resend key is revoked, confirm no credentials remain in tracked files or Git history, fix any remaining logging risks, commit database migrations, deploy, and run Lighthouse on the real URL.
2. Replace the in-memory limiters with a shared store and set a hard spend limit on the LLM key.
3. Complete the three customer interviews and change the product based on what they say.
4. Week 2: build a small evaluation set for the intake prompt, cite a source for every tier placement or remove the claim, add the low-savings "tell me when prices drop" signup, and add basic analytics for the funnel in [METRICS.md](METRICS.md).
5. Add a Playwright test for the main path (analyze, save, share, email).

The order is deliberate: safety and correctness first, evidence from real users second, polish third. I would not add new features, such as the bonus items, until the three customer conversations have shown which problem matters most.