import type { ReactNode } from "react";
import type { FieldOrigin } from "@/lib/workload/types";

export const controlClass =
  "w-full rounded-xl border border-line bg-surface-2/70 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-red-400/70 aria-[invalid=true]:ring-red-400/20 disabled:cursor-not-allowed disabled:opacity-50";

const ORIGIN_COPY: Record<FieldOrigin, string> = {
  inferred: "Inferred, please review",
  unknown: "Not stated, please fill in",
};

export function OriginBadge({ origin }: { origin?: FieldOrigin }) {
  if (!origin) return null;
  const tone =
    origin === "inferred"
      ? "border-amber-300/40 bg-amber-300/10 text-amber-200"
      : "border-sky-300/40 bg-sky-300/10 text-sky-200";
  return (
    <span
      className={`ml-2 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone}`}
    >
      {ORIGIN_COPY[origin]}
    </span>
  );
}

interface FieldProps {
  id: string;
  label: string;
  origin?: FieldOrigin;
  error?: string;
  hint?: string;
  children: (aria: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}

/** Label + control + hint + error, wired together for screen readers. */
export function Field({ id, label, origin, error, hint, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        <OriginBadge origin={origin} />
      </label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": describedBy,
      })}
      {hint ? (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
