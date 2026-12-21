# METRICS

Tokenwise is used a few times a year by most people, so daily active users is the wrong measure. **Instrumentation check (source code inspected):** there is no analytics library, event tracking or client-side tracking. Only the database holds data: `reports` (created time, savings, full result) and `leads` (band, email status). Everything else below is **proposed**.

## North Star

**Qualified reports per month:** saved reports whose genuine savings (`optimizationSavings`, excluding Meterline's 20%) are $1,000/month or more. It matches what Meterline wants, uses the call-to-action threshold, and cannot be inflated by the discount. *Today it can be computed by SQL on `reports.result`; no dashboard exists.*

## Three input metrics

| Metric | Definition and calculation | Why | Measured today? |
| --- | --- | --- | --- |
| Activation rate | Visitors who see a report ÷ landing visitors | Shows whether the form is usable | No: needs page events |
| Share/save rate | Reports saved ÷ reports viewed | Drives the growth loop | Partly: saved count in `reports`; views not counted |
| Qualified-lead rate | Leads on reports with genuine savings ≥ $1,000 ÷ saved reports | Sales quality | Partly: `leads` joins `reports` |

## Other metrics by area

| Area | Metric | Calculation | Status |
| --- | --- | --- | --- |
| Acquisition | Visits, source, email-capture rate | Analytics; leads ÷ visits | Proposed |
| Activation | Successful analysis rate; time to first result | Reports shown ÷ submissions; timestamp difference | Proposed |
| Engagement | Workloads per report | Length of `reports.workloads` | Derivable from DB |
| Engagement | Return visits | Repeat sessions in 90 days | Proposed |
| Conversion | High-savings CTA clicks; Meterline leads | Click events; booked calls from CRM | Proposed |
| Reliability | Report save success; email delivery | Non-201 ÷ requests; `leads.email_status` counts (`sent`, `failed`) | Email status: in DB. Save errors: logs only error names |
| Reliability | AI intake failure rate | 4xx/5xx ÷ intake calls | Proposed; no counter |
| Performance | Page load, analysis time, query latency | Lighthouse, Web Vitals, timing logs | Proposed; no Lighthouse run yet |

## Instrument first

1. A hosted, privacy-friendly page-event tool for visit, workload start, report viewed, save, email submit and CTA click.
2. A counter or log line per API outcome (201, 4xx, 429, 5xx) without personal data.
3. A weekly SQL report: reports, qualified reports, saved-with-email, `failed` emails.

## What would make me change direction

- Activation under 20% after 500 visits: the form is too hard; change intake.
- Fewer than 1 in 20 saved reports qualified after 100 reports: the audience pays too little for Meterline; change targeting.
- Over 10% of emails `failed` or over 5% save errors: fix reliability before promoting.
- No calls from 20 qualified leads: the offer is wrong.

These thresholds are guesses, not benchmarks.