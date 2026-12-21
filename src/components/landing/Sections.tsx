import Link from "next/link";

function SectionHeading({
  eyebrow,
  title,
  body,
}: {
  eyebrow: string;
  title: string;
  body?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-accent">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {body ? <p className="mt-4 text-lg leading-8 text-muted">{body}</p> : null}
    </div>
  );
}

const steps = [
  {
    n: "01",
    title: "Describe your workload",
    body: "Paste a sentence like “40k support chats a month and a nightly job tagging 200k tickets”. Or fill in the form yourself.",
  },
  {
    n: "02",
    title: "Review what we understood",
    body: "AI turns your words into structured lines. Inferred values are flagged so you can edit anything before a cent is calculated.",
  },
  {
    n: "03",
    title: "Get your savings report",
    body: "Instant cost breakdown, cheaper models that meet your quality bar, and the pricing levers you are missing. Share it with a link.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-t border-line py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading
          eyebrow="How it works"
          title="From a sentence to a savings report in under a minute"
        />
        <ol className="mt-14 grid gap-5 md:grid-cols-3">
          {steps.map((s) => (
            <li
              key={s.n}
              className="rounded-2xl border border-line bg-surface/70 p-6 transition hover:border-accent/40"
            >
              <span className="font-mono text-sm text-accent">{s.n}</span>
              <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
              <p className="mt-3 leading-7 text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const levers = [
  {
    title: "Model downgrade",
    body: "Cheapest models whose quality tier still meets your need for that exact task type.",
    tag: "Applied first",
  },
  {
    title: "Smart routing",
    body: "Send easy requests to a small model and keep hard ones on your current model.",
    tag: "Alternative to downgrade",
  },
  {
    title: "Prompt caching",
    body: "Savings on the repeated prefix, using each provider’s real cache pricing.",
    tag: "On the resulting model",
  },
  {
    title: "Batch pricing",
    body: "Discounts on the share of traffic that can wait up to 24 hours.",
    tag: "On the waitable share",
  },
  {
    title: "Committed capacity",
    body: "Meterline’s flat 20% off list price, applied last on whatever spend remains.",
    tag: "Applied last",
  },
  {
    title: "No double counting",
    body: "Levers are applied in a fixed order. Caching on a model you just replaced is never counted as savings.",
    tag: "Built in",
  },
];

export function Levers() {
  return (
    <section id="levers" className="scroll-mt-20 border-t border-line py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading
          eyebrow="Savings levers"
          title="Every lever that moves your bill, in the right order"
          body="Most teams pick one model at launch and never revisit it. Tokenwise checks all the levers together so the savings you see are real."
        />
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {levers.map((l) => (
            <li
              key={l.title}
              className="group rounded-2xl border border-line bg-gradient-to-b from-surface to-surface/40 p-6 transition hover:border-accent/40"
            >
              <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">
                {l.tag}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{l.title}</h3>
              <p className="mt-2 leading-7 text-muted">{l.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const trust = [
  {
    stat: "100%",
    label: "deterministic math",
    body: "AI only reads your description. Every cost and recommendation is plain code you can audit.",
  },
  {
    stat: "1 source",
    label: "per price",
    body: "Every price links to an official provider pricing page, with the date we last checked it.",
  },
  {
    stat: "0",
    label: "invented savings",
    body: "Already efficient? We say so. Small savings get an honest answer, not a sales pitch.",
  },
];

export function Trust() {
  return (
    <section id="trust" className="scroll-mt-20 border-t border-line py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading
          eyebrow="Why you can trust it"
          title="Built so an engineer who manages an LLM budget would agree"
        />
        <ul className="mt-14 grid gap-5 md:grid-cols-3">
          {trust.map((t) => (
            <li
              key={t.label}
              className="rounded-2xl border border-line bg-surface/70 p-7"
            >
              <p className="text-4xl font-semibold tracking-tight text-gradient">
                {t.stat}
              </p>
              <p className="mt-1 text-sm font-medium uppercase tracking-widest text-muted">
                {t.label}
              </p>
              <p className="mt-4 leading-7 text-muted">{t.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const faqs = [
  {
    q: "Is my data stored?",
    a: "Your workload text is sent to an AI model only to extract structured fields, and is not kept beyond that request. Reports you save are stored, and the public share link never includes your email or company name. You only enter an email after seeing results.",
  },
  {
    q: "How accurate is this?",
    a: "Costs are calculated from published list prices, so they are as accurate as the numbers you enter. Savings are estimates based on the assumptions shown in the report. Quality tiers are product judgements, so you should test a cheaper model on your own prompts before switching.",
  },
  {
    q: "Do I need to sign up?",
    a: "No. There is no login. You get your full report first and only enter an email if you want to save it.",
  },
  {
    q: "What if the AI intake fails?",
    a: "The tool falls back to the manual form with a clear message. The cost engine never depends on AI, so results are the same either way.",
  },
  {
    q: "What does Meterline do with my report?",
    a: "Meterline sells discounted committed-use API capacity and a routing gateway. If your savings are large, we offer a call. If they are small, we tell you honestly. Price-drop alerts are not currently available.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-line py-24">
      <div className="mx-auto max-w-3xl px-5">
        <SectionHeading eyebrow="FAQ" title="Questions people ask first" />
        <div className="mt-12 divide-y divide-line rounded-2xl border border-line bg-surface/70">
          {faqs.map((f) => (
            <details key={f.q} className="group px-6 py-5">
              <summary className="flex cursor-pointer items-center justify-between gap-4 text-left text-base font-medium">
                {f.q}
                <span
                  aria-hidden
                  className="faq-icon grid h-6 w-6 shrink-0 place-items-center text-xl text-accent transition-transform"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 leading-7 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="border-t border-line py-24">
      <div className="mx-auto max-w-4xl px-5">
        <div className="relative overflow-hidden rounded-3xl border border-line bg-surface px-6 py-16 text-center sm:px-12">
          <div
            aria-hidden
            className="absolute left-1/2 top-[-120px] h-[300px] w-[600px] -translate-x-1/2 rounded-full bg-accent/25 blur-[110px]"
          />
          <div className="relative">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Find out what your LLM bill should be
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-muted">
              It takes about a minute, costs nothing, and you will not be asked for
              an email until you have seen your numbers.
            </p>
            <Link
              href="/analyze"
              className="mt-8 inline-flex h-12 items-center justify-center rounded-full bg-accent px-8 text-base font-semibold text-[#04120d] shadow-[0_0_40px_-8px_rgba(52,211,153,0.7)] transition hover:bg-white"
            >
              Find my savings
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
