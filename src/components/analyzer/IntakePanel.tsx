"use client";

import { useId, useState } from "react";
import { extractWorkloads } from "@/lib/intake/client";
import {
  MAX_DESCRIPTION_CHARS,
  MIN_DESCRIPTION_CHARS,
} from "@/lib/intake/schema";
import type { WorkloadDraft } from "@/lib/workload/types";
import { controlClass } from "./Field";

export const EXAMPLE_DESCRIPTION =
  "We run a customer support chatbot using an expensive AI model, approximately 40,000 requests per month, with long system prompts. We also run a nightly job that classifies 200,000 support tickets.";

interface Props {
  description: string;
  onDescriptionChange: (value: string) => void;
  /** Called with extracted lines. The parent merges them into the form. */
  onExtracted: (workloads: WorkloadDraft[]) => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; count: number }
  | { kind: "error"; message: string };

export function IntakePanel({ description, onDescriptionChange, onExtracted }: Props) {
  const uid = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const trimmed = description.trim();
  const tooShort = trimmed.length < MIN_DESCRIPTION_CHARS;
  const loading = status.kind === "loading";

  async function handleExtract() {
    if (tooShort || loading) return;
    setStatus({ kind: "loading" });
    const result = await extractWorkloads(trimmed);
    if (result.ok) {
      onExtracted(result.workloads);
      setStatus({ kind: "success", count: result.workloads.length });
    } else {
      // The manual form is untouched on any failure.
      setStatus({ kind: "error", message: result.message });
    }
  }

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="rounded-2xl border border-line bg-gradient-to-b from-surface to-surface/60 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`${uid}-title`} className="text-xl font-semibold tracking-tight">
          Describe Your AI Workload
        </h2>
        <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent">
          Optional, AI-assisted
        </span>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
        Write it the way you would explain it to a colleague. AI turns your words
        into the form below; it never calculates costs, and it will not guess
        numbers you did not give it.
      </p>

      <label htmlFor={`${uid}-text`} className="sr-only">
        Describe your AI workload
      </label>
      <textarea
        id={`${uid}-text`}
        rows={5}
        maxLength={MAX_DESCRIPTION_CHARS}
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        placeholder={EXAMPLE_DESCRIPTION}
        aria-describedby={`${uid}-help`}
        className={`${controlClass} mt-5 min-h-36 resize-y leading-6`}
      />
      <div
        id={`${uid}-help`}
        className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
      >
        <button
          type="button"
          onClick={() => onDescriptionChange(EXAMPLE_DESCRIPTION)}
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          Use the example
        </button>
        <span aria-live="polite">
          {trimmed.length}/{MAX_DESCRIPTION_CHARS} characters
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={handleExtract}
          disabled={tooShort || loading}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-[#04120d] transition hover:bg-white disabled:cursor-not-allowed disabled:bg-accent/40 disabled:hover:bg-accent/40"
        >
          {loading ? (
            <>
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#04120d]/30 border-t-[#04120d]"
              />
              Extracting...
            </>
          ) : (
            "Extract My Workload"
          )}
        </button>
        {tooShort && trimmed.length > 0 ? (
          <p className="text-xs text-muted">
            Add a little more detail ({MIN_DESCRIPTION_CHARS}+ characters).
          </p>
        ) : null}
      </div>

      <div aria-live="polite" className="mt-4">
        {status.kind === "success" ? (
          <p className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm leading-6">
            Added {status.count} workload{status.count === 1 ? "" : "s"} to the form
            below. Please review them: fields marked{" "}
            <strong className="text-amber-200">Inferred</strong> are estimates and
            fields marked <strong className="text-sky-200">Not stated</strong> still
            need your input.
          </p>
        ) : null}
        {status.kind === "error" ? (
          <p
            role="alert"
            className="rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm leading-6 text-red-200"
          >
            {status.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
