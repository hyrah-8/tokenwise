# UNIT_ECONOMICS

**Status: no revenue, customers, conversion data or operating bills exist. Every figure below is a hypothetical assumption, labelled (H), used to show the arithmetic.** Replace them with real numbers as they arrive. The only real inputs are model prices from `PRICING_SOURCES.md` and the project's own limits.

## Business model
Tokenwise is free and has no product revenue. It is a lead-generation tool for Meterline. Value comes only from Meterline conversations (keep that separate from Tokenwise running costs).

## What a converted customer is worth (H)

- Customer commits **$10,000/month** of API spend through Meterline = $120,000/year (H).
- Meterline's gross margin on that spend: **10%** (H) → **$12,000/year gross profit**.
- Customer lifetime 2 years (H) → lifetime gross profit about $24,000. With a 3:1 LTV:CAC target, acceptable CAC is up to about **$8,000** per customer.

## Funnel needed (H)

Per 1,000 visitors: 40% finish a report (400) → 25% save with email (100) → 10% have genuine savings of $1,000/month or more (10) → 30% book a call (3) → 20% pay (**0.6 customers**).

Value of those 1,000 visitors: 0.6 × $12,000 = **$7,200 gross profit** per year.

## CAC by channel (H)

Paid budget is zero, so cost is founder time, valued at $50/hour (H).

| Channel (see GTM.md) | Time | Cost | Visitors (H) | Customers at 0.6 per 1,000 | CAC |
| --- | --- | --- | --- | --- | --- |
| Hacker News launch | 20 h | $1,000 | 3,000 | 1.8 | about $560 |
| X threads | 15 h | $750 | 1,500 | 0.9 | about $830 |
| Community answers | 20 h | $1,000 | 1,000 | 0.6 | about $1,670 |
| Newsletter pitches | 5 h | $250 | 1,000 | 0.6 | about $420 |

All are below the $8,000 limit **if** the funnel holds; visitor counts are guesses.

## What must be true for $1M ARR in 18 months

- If ARR means committed customer spend: $1,000,000 ÷ $120,000 ≈ **8.3, so 9 customers**. At 0.6 per 1,000 visitors that needs about **15,000 visitors** over 18 months, roughly 830 a month.
- If ARR means Meterline gross profit: $1,000,000 ÷ $12,000 ≈ **84 customers**, or about **140,000 visitors** (about 7,800 a month). This is much harder and needs a repeatable channel such as the Meterline-only sales channel in GTM.md.

## Cost drivers per report

- **AI intake (real prices):** `claude-haiku-5-5` at $0.10 input / $0.50 output per 1M tokens. The code's worst-case reservation is 2,200 input + 900 output tokens: 2,200 × $0.10/1M + 900 × $0.50/1M = **$0.00067 per call**.
- **Email (H):** $0.001 each; Resend's pricing was not verified.
- **Database (H):** 5 KB per report; 10,000/day ≈ 1.5 GB/month.
- **Hosting:** not estimated; the host's plan was not verified.

## Scaling the daily cost (H: 50% of reports use AI intake, 10% send an email)

| Reports/day | AI intake/day | Email/day | Total variable/day | Per month (30 d) |
| --- | --- | --- | --- | --- |
| 100 | 50 × $0.00067 = $0.03 | 10 × $0.001 = $0.01 | about **$0.04** | about $1.2 |
| 1,000 | 500 × $0.00067 = $0.34 | 100 × $0.001 = $0.10 | about **$0.44** | about $13 |
| 10,000 | 5,000 × $0.00067 = $3.35 | 1,000 × $0.001 = $1.00 | about **$4.35** | about $130 |

Variable cost stays in dollars per day; gross margin on Tokenwise itself is not meaningful because it has no revenue, so acquisition cost is what matters. At 10,000 reports a day the **$2/day intake cap** (about 2,985 worst-case calls) would be reached, so the cap or AI usage needs review within the $5/day assignment limit. Hosting and database plans are not estimated.

## Main risks

1. Conversion rates are guesses; interviews are pending.
2. High savings do not prove buying intent.
3. Estimates can be wrong, which damages trust.
4. Meterline's real margin and contract size are unknown to me.
5. Abuse: the in-memory limiter may let costs exceed the plan on serverless.