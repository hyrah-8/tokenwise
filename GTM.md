# GTM: Go-to-Market Plan

**Status: every item below is a proposal. No campaign has run, no post has been published, and there are no users or results yet.** Numbers marked "target" are goals I chose, not measurements.

## Target user

**Primary:** a founding engineer or head of engineering at a seed-to-Series-A startup (5 to 40 people) that ships an LLM feature (support bot, document pipeline, agent) and pays an LLM API bill the founders have started to notice, roughly $1,000 to $30,000 a month.
**Pain:** the bill is growing, nobody knows which workload drives it, and switching models feels risky without a reason they can defend to a co-founder.

## The trigger moment

An invoice jumps, or a finance or founder question lands: "why did our OpenAI bill double?" The engineer searches for "reduce OpenAI API cost", "LLM cost calculator", "Claude vs GPT price per token", "prompt caching savings". Tokenwise targets that search and that moment.

## Positioning

"A free, honest LLM cost check in five minutes." It is not a dashboard and does not need API keys or a login. It tells you when you are already efficient, which is the credibility hook. The value is a defensible estimate with assumptions shown.

## Where they spend time

Hacker News (Show HN), X (AI engineer lists), Reddit (r/LocalLLaMA, r/OpenAI, r/ClaudeAI, r/ExperiencedDevs), the LangChain, LlamaIndex and Latent Space Discords or Slacks, and newsletters such as TLDR AI and Latent Space.

## First 100 users in 30 days, no paid budget (target)
1. **Week 1: Show HN** with the shareable report as the demo ("I built a tool that tells you what your LLM bill could be"). Post a real example report.
2. **Week 1 to 2: X thread** showing three real example reports (anonymised inputs, clearly labelled as examples) and the honest "you're already efficient" case. Reply to people complaining about API bills with a report link, not a pitch.
3. **Weeks 2 to 3: communities.** Answer cost questions in the Discords and subreddits above with a specific calculation and the link. Follow each community's self-promotion rules.
4. **Weeks 3 to 4: newsletter submissions** to two or three newsletters with a short, factual pitch.
5. **Loop:** every saved report is a public link with a rich preview. Users paste it into Slack or X when asking "should we switch?" That is the growth loop.

Target: 100 completed reports and 15 saved with an email by day 30. Assumption: roughly 1 in 4 visitors who finish a report save it, and about 400 to 800 qualified visits come from the above. Both are guesses.

## Conversion funnel and activation

Visit → starts a workload → report viewed (**activation**) → report saved/shared → email captured → high-savings call to action → call booked. Activation means "saw a report with at least one workload". Definitions are in [METRICS.md](METRICS.md); none are instrumented yet.

## One channel only Meterline could use

Meterline can put Tokenwise in front of its own sales conversations: every inbound lead and every prospect on a call receives a pre-filled Tokenwise report of their stack before the meeting, and Meterline's existing partner and reseller relationships can distribute it to API customers. A solo developer has no such access.

## Retention

Estimating spend is an occasional task, so retention is not daily use. Proposed: a price-change alert email when a provider changes a price for a saved report's stack (not built today), and a "re-check in 90 days" reminder, only for users who ask.

## What good week-1 numbers look like (targets)

- 300 visits, 120 workload starts, 80 reports viewed (activation about 25%).
- 20 reports shared or saved, 10 emails.
- Under 3% API errors.

## Risks and assumptions

- **Estimates may be wrong.** If users distrust the numbers, the tool fails. Mitigation: show assumptions and dates.
- **The conversion rates above are unvalidated**; real interviews ([CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md)) are still pending.
- **Hacker News is unpredictable**, so the plan does not rely on one channel.
- **Lead quality**: the "high savings" threshold ($1,000 a month of genuine savings) is a rule, not evidence of buying intent.
- **The product must be deployed first.** No live URL exists yet.