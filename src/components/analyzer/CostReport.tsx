import { TIER_LABEL, getModel, providerName } from "@/lib/catalog";
import {
  LEVER_LABEL,
  LEVER_ORDER,
  analyzeWorkloads,
  type LeverId,
  type LineReport,
  type Report,
} from "@/lib/engine";
import {
  QUALITY_LABEL,
  TASK_LABEL,
  type Workload,
} from "@/lib/workload/types";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: n >= 100 ? 0 : 2,
  });

const LEVER_BAR: Record<LeverId, string> = {
  downgrade: "bg-accent",
  routing: "bg-violet",
  caching: "bg-sky-400",
  batch: "bg-amber-300",
  committed: "bg-fuchsia-400",
};

const BAND_MESSAGE = {
  high: "Your potential savings are large. These numbers are estimates, so test any change on your own prompts before switching.",
  medium: "There are real savings here, but they are moderate. Test any change on your own prompts first.",
  low: "You are already running efficiently. The savings available are small, and we would rather tell you that than invent more.",
} as const;

export function CostReport({ workloads }: { workloads: Workload[] }) {
  const report = analyzeWorkloads(workloads);
  const { totals } = report;

  return (
    <section aria-labelledby="report-title" className="space-y-6">
      <div className="rounded-2xl border border-accent/30 bg-accent/5 p-5 sm:p-7">
        <h2 id="report-title" className="text-xl font-semibold tracking-tight">
          Your savings report
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted">{BAND_MESSAGE[totals.band]}</p>

        <dl className="mt-6 grid gap-3 sm:grid-cols-4">
          <Stat label="Spend today" value={money(totals.currentMonthly)} sub="per month" />
          <Stat label="Optimised spend" value={money(totals.optimizedMonthly)} sub="per month" />
          <Stat
            label="You could save"
            value={money(totals.monthlySavings)}
            sub={`per month (${totals.savingsPct.toFixed(0)}%)`}
            highlight
          />
          <Stat label="Annual savings" value={money(totals.annualSavings)} sub="per year" highlight />
        </dl>
      </div>

      <LeverBreakdown report={report} />

      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Breakdown by workload</h3>
        {report.lines.map((line, i) => (
          <LineCard key={line.workloadId} index={i} line={line} workload={workloads[i]} />
        ))}
      </div>

      <details className="rounded-2xl border border-line bg-surface/70 px-5 py-4 text-sm">
        <summary className="cursor-pointer font-medium">How these numbers are calculated</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 leading-6 text-muted">
          {report.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </section>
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
      className={`rounded-xl border p-4 ${
        highlight ? "border-accent/40 bg-accent/10" : "border-line bg-surface-2/70"
      }`}
    >
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${highlight ? "text-accent" : ""}`}
      >
        {value}
      </dd>
      <dd className="text-xs text-muted">{sub}</dd>
    </div>
  );
}

function LeverBreakdown({ report }: { report: Report }) {
  const { byLever, monthlySavings } = report.totals;
  const max = Math.max(...LEVER_ORDER.map((l) => byLever[l]), 0);
  return (
    <div className="rounded-2xl border border-line bg-surface/80 p-5 sm:p-6">
      <h3 className="text-lg font-semibold">Savings by method</h3>
      <p className="mt-1 text-sm text-muted">
        Applied in this order, each on the spend left by the one before. They add up to{" "}
        {money(monthlySavings)} per month with nothing counted twice.
      </p>
      <ol className="mt-5 space-y-4">
        {LEVER_ORDER.map((id) => (
          <li key={id}>
            <div className="flex justify-between gap-3 text-sm">
              <span>{LEVER_LABEL[id]}</span>
              <span className="font-mono tabular-nums text-muted">
                {byLever[id] > 0 ? money(byLever[id]) : "$0"}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5">
              <div
                className={`h-full rounded-full ${LEVER_BAR[id]}`}
                style={{ width: max > 0 ? `${(byLever[id] / max) * 100}%` : "0%" }}
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function modelLabel(key: string) {
  const m = getModel(key);
  return m ? `${TIER_LABEL[m.tier]}: ${m.displayName}` : key;
}

function LineCard({
  index,
  line,
  workload,
}: {
  index: number;
  line: LineReport;
  workload: Workload;
}) {
  const current = getModel(line.currentModelKey);
  return (
    <article className="rounded-2xl border border-line bg-surface/80 p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold">
            Workload {index + 1}: {providerName(workload.provider)}{" "}
            {current?.displayName}
          </h4>
          <p className="mt-1 text-sm text-muted">
            {workload.monthlyRequests.toLocaleString("en-US")} requests/month ·{" "}
            {TASK_LABEL[workload.taskType]} · {QUALITY_LABEL[workload.quality]}
          </p>
        </div>
        <div className="text-right font-mono text-sm tabular-nums">
          <p className="text-muted line-through">{money(line.currentMonthly)}</p>
          <p className="text-lg font-semibold text-accent">{money(line.optimizedMonthly)}</p>
        </div>
      </header>

      <div className="mt-4 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm leading-6">
        <p className="font-medium">
          {line.strategy === "none"
            ? `Stay on ${current?.displayName}`
            : line.strategy === "downgrade"
              ? `Switch to ${modelLabel(line.segments[0].modelKey)}`
              : `Route ${Math.round(line.segments[0].share * 100)}% of requests to ${modelLabel(line.segments[0].modelKey)}`}
        </p>
        {line.alternative ? (
          <p className="mt-1 text-muted">
            Not counted: {line.alternative.kind === "routing" ? "smart routing" : "a model downgrade"} is an
            alternative to this and would save {money(line.alternative.totalSavings)} per month overall.
          </p>
        ) : null}
      </div>

      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {LEVER_ORDER.map((id) => (
          <li key={id} className="flex justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
            <span className="text-muted">{LEVER_LABEL[id]}</span>
            <span className="font-mono tabular-nums">{money(line.levers[id])}</span>
          </li>
        ))}
      </ul>

      {line.options.length > 1 ? (
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">Top options</p>
          <ol className="mt-2 space-y-1.5 text-sm">
            {line.options.map((o) => (
              <li key={o.label} className="flex justify-between gap-3">
                <span>{o.label}</span>
                <span className="shrink-0 font-mono tabular-nums text-muted">
                  {money(o.optimizedMonthly)}/mo
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {line.notes.length > 0 ? (
        <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs leading-5 text-amber-200/90">
          {line.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}