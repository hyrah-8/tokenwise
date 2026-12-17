import Link from "next/link";
import { SampleReport } from "./SampleReport";

const providers = [
  "OpenAI",
  "Anthropic",
  "Google Gemini",
  "Mistral",
  "DeepSeek",
  "Llama on Groq / Together",
];

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="bg-grid absolute inset-0" />
      <div
        aria-hidden
        className="absolute left-1/2 top-[-220px] h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-accent/20 blur-[130px]"
      />
      <div
        aria-hidden
        className="absolute right-[-160px] top-40 h-[380px] w-[380px] rounded-full bg-violet/20 blur-[120px]"
      />

      <div className="relative mx-auto grid max-w-6xl gap-14 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
        <div className="rise">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-xs font-medium text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Free · No login · Results in seconds
          </p>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Stop overpaying for <span className="text-gradient">LLM APIs.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            Describe your workload in plain English. Tokenwise finds cheaper models,
            caching and batch savings, and shows exactly what you could save every
            month.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/analyze"
              className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-7 text-base font-semibold text-[#04120d] shadow-[0_0_40px_-8px_rgba(52,211,153,0.7)] transition hover:bg-white"
            >
              Find my savings
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-surface/60 px-7 text-base font-medium transition hover:border-accent/60"
            >
              See how it works
            </a>
          </div>
          <p className="mt-5 text-sm text-muted">
            Deterministic math, every price sourced to an official pricing page.
          </p>

          <div className="mt-10">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">
              Compares models across
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {providers.map((p) => (
                <li
                  key={p}
                  className="rounded-full border border-line bg-surface/60 px-3 py-1.5 text-sm text-foreground/90"
                >
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rise [animation-delay:150ms]">
          <SampleReport />
        </div>
      </div>
    </section>
  );
}
