const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

// Illustrative numbers only. Real reports come from the deterministic cost engine.
const SAMPLE = {
  current: 8420,
  optimised: 3190,
  levers: [
    { label: "Model downgrade", value: 2340, color: "bg-accent" },
    { label: "Smart routing", value: 1180, color: "bg-violet" },
    { label: "Prompt caching", value: 960, color: "bg-sky-400" },
    { label: "Batch pricing", value: 450, color: "bg-amber-300" },
    { label: "Committed capacity", value: 300, color: "bg-fuchsia-400" },
  ],
};

export function SampleReport() {
  const monthly = SAMPLE.current - SAMPLE.optimised;
  const max = Math.max(...SAMPLE.levers.map((l) => l.value));

  return (
    <figure
      className="relative rounded-2xl border border-line bg-surface/80 p-5 shadow-2xl shadow-black/50 backdrop-blur sm:p-6"
      aria-label="Sample savings report, illustrative numbers"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-px rounded-2xl bg-gradient-to-b from-white/10 to-transparent opacity-60 [mask-image:linear-gradient(#000,transparent_40%)]"
      />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Support bot + nightly tagging</p>
          <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">
            Sample report
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <Stat label="Spend today" value={usd(SAMPLE.current)} sub="per month" />
          <Stat label="Optimised" value={usd(SAMPLE.optimised)} sub="per month" />
          <Stat
            label="You save"
            value={usd(monthly * 12)}
            sub="per year"
            highlight
          />
        </div>

        <div className="mt-6">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            Savings by lever / month
          </p>
          <ul className="mt-3 space-y-3">
            {SAMPLE.levers.map((l) => (
              <li key={l.label}>
                <div className="flex justify-between text-sm">
                  <span className="text-foreground/90">{l.label}</span>
                  <span className="font-mono tabular-nums text-muted">
                    {usd(l.value)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5">
                  <div
                    className={`h-full rounded-full ${l.color}`}
                    style={{ width: `${(l.value / max) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <figcaption className="mt-5 border-t border-line pt-4 text-xs leading-5 text-muted">
          Illustrative example for a 40k chats/month support bot plus a nightly job
          tagging 200k tickets. Your report uses your own numbers.
        </figcaption>
      </div>
    </figure>
  );
}

function Stat({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3 ${
        highlight
          ? "border-accent/40 bg-accent/10"
          : "border-line bg-surface-2/70"
      }`}
    >
      <p className="text-[11px] text-muted">{label}</p>
      <p
        className={`mt-1 font-mono text-lg font-semibold tabular-nums sm:text-xl ${
          highlight ? "text-accent" : ""
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-muted">{sub}</p>
    </div>
  );
}
