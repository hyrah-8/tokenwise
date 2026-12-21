# LANDING_COPY

Copy for the Tokenwise landing page. Rules followed: no guaranteed savings, no accuracy or performance claims without evidence, no fake testimonials or customer logos. Statements about features describe what exists in the code today. The first section is the copy; the last section lists claims on the **current** landing page that the code does not support.

## 1. Hero

**Headline (8 words):**
Find out what your LLM bill could be.

**Subheadline (19 words):**
Describe your workloads in plain English. Get a transparent estimate of savings from cheaper models, caching and batch pricing.

## 2. Calls to action

- **Primary:** Analyze my LLM spend
- **Secondary:** See an example report
- Small print under the primary button: Free. No login. You only enter an email if you want the report saved.

## 3. Problem

LLM bills grow faster than anyone plans for. Flagship models can cost many times more than smaller ones, repeated prompts are billed in full unless you cache them, and work that could wait a day often runs at real-time prices. Most teams only find out which of these they are missing when the invoice arrives.

## 4. How it works

1. **Describe it.** Type what you run, or fill in a short form: model, requests per month, tokens, task type and quality bar.
2. **Review it.** If you used plain English, check the fields we extracted. Anything we guessed is marked.
3. **See the numbers.** Get your current monthly cost, an optimised cost, and the savings from each lever, line by line.
4. **Share it.** Save the report for a public link with no email or company name on it.

## 5. Features

- **Plain-English intake.** An AI model turns your description into form fields, which you review before anything is calculated. If it fails, the form still works.
- **Calculated from published prices.** Costs come from provider list prices, each with an official source and a check date. Code does the maths, not an AI.
- **Several workloads.** Add a chat assistant, a nightly batch job and more in one report.
- **Every lever, no double counting.** Model downgrade or routing, prompt caching and batch pricing, applied in a fixed order and shown separately.
- **Honest results.** If you are already efficient, the report says so.
- **Shareable.** A public report page with a link preview card.

## 6. Optimization benefits

- See which workload drives the bill.
- Learn which lever matters for your stack before you spend engineering time.
- Get a defensible, itemised estimate to show a co-founder or finance.
- Understand what a committed-capacity discount would add, shown separately from savings you can get on your own.

## 7. Example results disclaimer

Example reports are illustrations built from the numbers entered. Your results depend on your inputs. Savings are estimates from list prices, not guarantees, and they do not measure whether a cheaper model gives good enough answers for your task. Test a cheaper model on your own prompts before switching.

## 8. Trust and transparency

- Every price links to an official provider page and shows when we checked it.
- The maths is deterministic and covered by automated tests.
- The assumptions behind each estimate (such as the share of requests assumed easy for routing) are shown in the report.
- We do not need your API keys or usage data.
- Shared reports contain workloads and savings, never your email or company name.
- We will say when there is little to save.

## 9. Social proof block

> **MOCKED: placeholder content, not real customers.** No customer testimonials exist yet. Replace this block with real, permissioned quotes from the customer conversations before launch.

*"[Real quote from interview 1 goes here]", [initials, role, company stage]*

Facts that are true today and can be shown instead of quotes (verify each before publishing):

- Prices for six providers, each with an official source.
- An automated test suite on the cost engine.

## 10. FAQ

**Is my data stored?**
The text you type for AI intake is sent to an AI provider to extract fields; Tokenwise does not save it. If you save a report, its workloads and results are stored and get a public link. That public page never shows your email or company name. If you enter an email, we store it with your optional company, role and spend band, separately from the report, and use it once to send your report link. We do not add you to a marketing list.

**How accurate is this?**
Costs are calculated from published list prices, so they are only as accurate as the numbers you enter. Savings are estimates. Prices change, quality tiers are a judgement rather than a measurement, and some assumptions (for example the routing split) are planning figures. Each report lists its assumptions. Test any change on your own prompts.

**Do I need to sign up?**
No. You see your full report first. Email is only for saving or emailing the report.

**What if the AI intake fails?**
You get a clear message and the manual form, which gives identical results. The cost engine never depends on AI.

**What does Meterline do with my report?**
Meterline sells committed-use API capacity. If your genuine savings are large, we show a way to talk to Meterline. If they are small, the report says so honestly. [Confirm this wording with Meterline.]

## 11. Footer copy

Tokenwise is a free tool. Estimates use published list prices and are not financial advice or a guarantee. Prices checked on the dates shown in the report. Meterline is a fictional company created for this assignment.

## 12. Audit: claims on the current landing page that the code does not support

I read `src/components/landing/Sections.tsx` and `Hero.tsx`. These are reported, not changed.

1. **FAQ "How accurate is this?"** says quality tiers are "grounded in public benchmarks". `MODEL_TIERS.md` describes the tier mapping as a product judgement with no benchmark support. The copy above removes the claim. Either add real sources or change the page.
2. **FAQ "What does Meterline do with my report?"** says that for small savings the user is offered "a price-drop alert instead". That signup is **not built**. Remove the sentence or build the feature.
3. The current hero headline ("Stop overpaying for LLM APIs.") is 5 words and valid, but it assumes the visitor is overpaying. The copy above is more neutral.
4. The Meterline description (committed-use capacity and a routing gateway) matches the assignment text. The landing page sample report is labelled "illustrative numbers" in its accessibility label; check that the same label is visible on screen.