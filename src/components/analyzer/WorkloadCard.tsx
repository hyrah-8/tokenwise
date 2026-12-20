"use client";

import { useId, useState } from "react";
import {
  PROVIDERS,
  TIER_LABEL,
  getModel,
  isPriced,
  modelsForProvider,
} from "@/lib/catalog/index";
import {
  QUALITY_LABEL,
  QUALITY_LEVELS,
  TASK_LABEL,
  TASK_TYPES,
  type FieldName,
  type WorkloadDraft,
} from "@/lib/workload/types";
import { validateDraft } from "@/lib/workload/validate";
import { Field, controlClass } from "./Field";

interface Props {
  index: number;
  draft: WorkloadDraft;
  canRemove: boolean;
  /** True after the user pressed Analyze: reveal every error. */
  showAllErrors: boolean;
  onChange: <K extends FieldName>(field: K, value: WorkloadDraft[K]) => void;
  onRemove: () => void;
}

const usd = (n: number) => `$${n < 1 ? n.toString() : n.toFixed(2)}`;

export function WorkloadCard({
  index,
  draft,
  canRemove,
  showAllErrors,
  onChange,
  onRemove,
}: Props) {
  const uid = useId();
  const [touched, setTouched] = useState<Set<FieldName>>(new Set());
  const result = validateDraft(draft);
  const errors = result.ok ? {} : result.errors;

  const touch = (f: FieldName) =>
    setTouched((prev) => (prev.has(f) ? prev : new Set(prev).add(f)));
  const errorFor = (f: FieldName) =>
    showAllErrors || touched.has(f) ? errors[f] : undefined;
  const fid = (f: FieldName) => `${uid}-${f}`;

  const models = draft.provider ? modelsForProvider(draft.provider) : [];
  const model = getModel(draft.modelKey);

  const numberProps = (f: FieldName, value: string) => ({
    type: "number" as const,
    inputMode: "decimal" as const,
    min: 0,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange(f, e.target.value as never),
    onBlur: () => touch(f),
    className: controlClass,
  });

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="rounded-2xl border border-line bg-surface/80 p-5 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h3 id={`${uid}-title`} className="text-base font-semibold">
          Workload {index + 1}
        </h3>
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={`Remove workload ${index + 1}`}
          title={canRemove ? "Remove this workload" : "At least one workload is required"}
          className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted transition hover:border-red-400/60 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:text-muted"
        >
          Remove
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id={fid("provider")}
          label="Provider"
          origin={draft.origins.provider}
          error={errorFor("provider")}
        >
          {(aria) => (
            <select
              {...aria}
              className={controlClass}
              value={draft.provider}
              onChange={(e) => {
                onChange("provider", e.target.value as WorkloadDraft["provider"]);
                touch("provider");
              }}
            >
              <option value="" disabled>
                Select a provider
              </option>
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field
          id={fid("modelKey")}
          label="Model"
          origin={draft.origins.modelKey}
          error={errorFor("modelKey")}
          hint={
            model?.pricing
              ? `${usd(model.pricing.inputPerM)} in / ${usd(model.pricing.outputPerM)} out per 1M tokens. Checked ${model.checkedOn}.`
              : undefined
          }
        >
          {(aria) => (
            <select
              {...aria}
              className={controlClass}
              value={draft.modelKey}
              disabled={!draft.provider}
              onChange={(e) => {
                onChange("modelKey", e.target.value);
                touch("modelKey");
              }}
            >
              <option value="" disabled>
                {draft.provider ? "Select a model" : "Choose a provider first"}
              </option>
              {models.map((m) => (
                <option key={m.key} value={m.key} disabled={!isPriced(m)}>
                  {TIER_LABEL[m.tier]}: {m.displayName}
                  {isPriced(m) ? "" : " (pricing unavailable)"}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field
          id={fid("monthlyRequests")}
          label="Requests per month"
          origin={draft.origins.monthlyRequests}
          error={errorFor("monthlyRequests")}
        >
          {(aria) => (
            <input
              {...aria}
              {...numberProps("monthlyRequests", draft.monthlyRequests)}
              step={1}
              placeholder="e.g. 40000"
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field
            id={fid("inputTokens")}
            label="Avg input tokens"
            origin={draft.origins.inputTokens}
            error={errorFor("inputTokens")}
          >
            {(aria) => (
              <input
                {...aria}
                {...numberProps("inputTokens", draft.inputTokens)}
                step={1}
                placeholder="e.g. 1500"
              />
            )}
          </Field>
          <Field
            id={fid("outputTokens")}
            label="Avg output tokens"
            origin={draft.origins.outputTokens}
            error={errorFor("outputTokens")}
          >
            {(aria) => (
              <input
                {...aria}
                {...numberProps("outputTokens", draft.outputTokens)}
                step={1}
                placeholder="e.g. 300"
              />
            )}
          </Field>
        </div>

        <Field
          id={fid("taskType")}
          label="Task type"
          origin={draft.origins.taskType}
          error={errorFor("taskType")}
        >
          {(aria) => (
            <select
              {...aria}
              className={controlClass}
              value={draft.taskType}
              onChange={(e) => {
                onChange("taskType", e.target.value as WorkloadDraft["taskType"]);
                touch("taskType");
              }}
            >
              <option value="" disabled>
                Select a task type
              </option>
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_LABEL[t]}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field
          id={fid("quality")}
          label="Quality requirement"
          origin={draft.origins.quality}
          error={errorFor("quality")}
        >
          {(aria) => (
            <select
              {...aria}
              className={controlClass}
              value={draft.quality}
              onChange={(e) => {
                onChange("quality", e.target.value as WorkloadDraft["quality"]);
                touch("quality");
              }}
            >
              <option value="" disabled>
                Select a quality level
              </option>
              {QUALITY_LEVELS.map((q) => (
                <option key={q} value={q}>
                  {QUALITY_LABEL[q]}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field
          id={fid("repeatedPrefixPct")}
          label="Repeated prefix (%)"
          origin={draft.origins.repeatedPrefixPct}
          error={errorFor("repeatedPrefixPct")}
          hint="Share of the input that is an identical prefix each time, such as a long system prompt. Used for prompt-caching savings."
        >
          {(aria) => (
            <input
              {...aria}
              {...numberProps("repeatedPrefixPct", draft.repeatedPrefixPct)}
              max={100}
              step="any"
              placeholder="0 to 100"
            />
          )}
        </Field>

        <Field
          id={fid("batchEligiblePct")}
          label="Batch-eligible (%)"
          origin={draft.origins.batchEligiblePct}
          error={errorFor("batchEligiblePct")}
          hint="Share of requests that can wait up to 24 hours, such as nightly jobs. Used for batch-pricing savings."
        >
          {(aria) => (
            <input
              {...aria}
              {...numberProps("batchEligiblePct", draft.batchEligiblePct)}
              max={100}
              step="any"
              placeholder="0 to 100"
            />
          )}
        </Field>
      </div>
    </section>
  );
}
