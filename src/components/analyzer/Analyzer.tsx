"use client";

import { useEffect, useRef, useState } from "react";
import { TIER_LABEL, getModel, providerName } from "@/lib/catalog";
import {
  MAX_WORKLOADS,
  addWorkload,
  appendExtracted,
  createDraft,
  removeWorkload,
  updateField,
} from "@/lib/workload/ops";
import {
  clearState,
  getBrowserStore,
  loadState,
  saveState,
} from "@/lib/workload/storage";
import {
  TASK_LABEL,
  QUALITY_LABEL,
  type FieldName,
  type Workload,
  type WorkloadDraft,
} from "@/lib/workload/types";
import { validateAll } from "@/lib/workload/validate";
import { IntakePanel } from "./IntakePanel";
import { WorkloadCard } from "./WorkloadCard";

const fmt = (n: number) => n.toLocaleString("en-US");

export function Analyzer() {
  // null until the browser has loaded saved state, so server and client markup match.
  const [workloads, setWorkloads] = useState<WorkloadDraft[] | null>(null);
  const [description, setDescription] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [ready, setReady] = useState<Workload[] | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  // Restore saved state once on mount.
  useEffect(() => {
    const saved = loadState(getBrowserStore());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setWorkloads(saved ? saved.workloads : [createDraft()]);
    if (saved) setDescription(saved.description);
  }, []);

  // Persist on every change after hydration.
  useEffect(() => {
    if (!workloads) return;
    const ok = saveState(getBrowserStore(), { workloads, description });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reflect storage availability
    setStorageWarning(!ok);
  }, [workloads, description]);

  if (!workloads) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-16" aria-busy="true">
        <p className="text-sm text-muted">Loading your saved workloads...</p>
      </div>
    );
  }

  const change = <K extends FieldName>(
    id: string,
    field: K,
    value: WorkloadDraft[K],
  ) => {
    setWorkloads((prev) => (prev ? updateField(prev, id, field, value) : prev));
    setReady(null);
  };

  function handleAnalyze() {
    setAttempted(true);
    const result = validateAll(workloads!);
    if (!result.valid) {
      setReady(null);
      // Move focus to the first problem for keyboard and screen-reader users.
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    // Hand-off point for the deterministic cost engine (built next).
    setReady(result.workloads);
    requestAnimationFrame(() =>
      summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  }

  function handleReset() {
    clearState(getBrowserStore());
    setWorkloads([createDraft()]);
    setDescription("");
    setAttempted(false);
    setReady(null);
    setConfirmReset(false);
  }

  const validation = validateAll(workloads);
  const invalidCount = Object.keys(validation.errorsById).length;

  return (
    <div className="relative">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-accent/10 to-transparent"
      />
      <div className="relative mx-auto max-w-4xl px-5 pb-24 pt-12">
        <header className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">
            Workload analyzer
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Tell us what you run. We will find the savings.
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-muted">
            Describe your workload in plain English or fill in the form. Your
            entries are saved in this browser so you can come back to them.
          </p>
        </header>

        <div className="space-y-10">
          <IntakePanel
            description={description}
            onDescriptionChange={setDescription}
            onExtracted={(extracted) => {
              setWorkloads((prev) => appendExtracted(prev ?? [], extracted));
              setAttempted(false);
              setReady(null);
            }}
          />

          <section aria-labelledby="workloads-title">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2
                  id="workloads-title"
                  className="text-xl font-semibold tracking-tight"
                >
                  Your workloads
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Add one line per workload, for example a support chatbot and a
                  nightly classification job.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {confirmReset ? (
                  <>
                    <span className="text-sm text-muted">Clear everything?</span>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="rounded-full bg-red-400/90 px-4 py-2 text-sm font-semibold text-[#1a0505] transition hover:bg-red-300"
                    >
                      Yes, reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-red-400/60 hover:text-red-300"
                  >
                    Reset form
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-5">
              {workloads.map((draft, i) => (
                <WorkloadCard
                  key={draft.id}
                  index={i}
                  draft={draft}
                  canRemove={workloads.length > 1}
                  showAllErrors={attempted}
                  onChange={(field, value) => change(draft.id, field, value)}
                  onRemove={() => {
                    setWorkloads((prev) => (prev ? removeWorkload(prev, draft.id) : prev));
                    setReady(null);
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setWorkloads((prev) => (prev ? addWorkload(prev) : prev));
                setReady(null);
              }}
              disabled={workloads.length >= MAX_WORKLOADS}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-medium text-muted transition hover:border-accent/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-6"
            >
              <span aria-hidden className="text-lg leading-none">
                +
              </span>
              Add Workload
              {workloads.length >= MAX_WORKLOADS ? ` (max ${MAX_WORKLOADS})` : ""}
            </button>
          </section>

          <div className="rounded-2xl border border-line bg-surface/80 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p aria-live="polite" className="text-sm text-muted">
                {attempted && invalidCount > 0
                  ? `${invalidCount} workload${invalidCount === 1 ? " needs" : "s need"} attention before we can analyze.`
                  : `${workloads.length} workload${workloads.length === 1 ? "" : "s"} entered.`}
              </p>
              <button
                type="button"
                onClick={handleAnalyze}
                className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-8 text-base font-semibold text-[#04120d] shadow-[0_0_40px_-8px_rgba(52,211,153,0.7)] transition hover:bg-white"
              >
                Analyze My AI Costs
              </button>
            </div>
            {storageWarning ? (
              <p className="mt-3 text-xs text-amber-200">
                Your browser is blocking storage, so entries will not be saved
                between visits.
              </p>
            ) : null}
          </div>

          <div ref={summaryRef} aria-live="polite">
            {ready ? <ReadySummary workloads={ready} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ReadySummary({ workloads }: { workloads: Workload[] }) {
  return (
    <section className="rounded-2xl border border-accent/30 bg-accent/5 p-5 sm:p-6">
      <h2 className="text-lg font-semibold">
        Inputs validated: {workloads.length} workload
        {workloads.length === 1 ? "" : "s"} ready for analysis
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        These are the exact values the cost engine will use. The engine that
        turns them into savings is the next piece of the build, so no costs are
        shown yet and nothing here is an estimate.
      </p>
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
        {workloads.map((w, i) => {
          const model = getModel(w.modelKey);
          return (
            <li key={w.id} className="px-4 py-3 text-sm">
              <p className="font-medium">
                {i + 1}. {providerName(w.provider)} ·{" "}
                {model ? `${TIER_LABEL[model.tier]}: ${model.displayName}` : w.modelKey}
              </p>
              <p className="mt-1 leading-6 text-muted">
                {fmt(w.monthlyRequests)} requests/month · {fmt(w.inputTokens)} in /{" "}
                {fmt(w.outputTokens)} out tokens · {TASK_LABEL[w.taskType]} ·{" "}
                {QUALITY_LABEL[w.quality]} · {w.repeatedPrefixPct}% repeated prefix ·{" "}
                {w.batchEligiblePct}% batch-eligible
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
