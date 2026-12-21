"use client";

import { useRef, useState } from "react";
import type { Workload } from "@/lib/workload/types";
import { LeadCaptureForm } from "./LeadCaptureForm";

type Saved = {
  /** The workloads this link was saved for, so a changed form never shows a stale link. */
  signature: string;
  /** The saved report's id. The lead form uses it so no second report is saved. */
  id: string;
  url: string;
  copied: boolean;
};

type ApiResponse = { ok: true; id: string; url: string } | { ok: false; message?: string };

/**
 * Saves the validated workloads through POST /api/reports, then copies the
 * returned public link. The server recalculates everything; only raw inputs
 * are sent. Once saved, the email form appears below the link and reuses the
 * same report id. No secrets or server-only modules are used here.
 */
export function ShareReportButton({ workloads }: { workloads: Workload[] }) {
  const signature = JSON.stringify(workloads);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const current = saved && saved.signature === signature ? saved : null;

  async function copy(url: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  }

  async function handleClick() {
    if (inFlight.current) return; // ignore repeated clicks while a save is running
    setError(null);

    // Already saved for these exact inputs: copy the same link, do not create a duplicate.
    if (current) {
      const copied = await copy(current.url);
      setSaved({ ...current, copied });
      return;
    }

    inFlight.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workloads: workloads.map((w) => ({
            provider: w.provider,
            modelKey: w.modelKey,
            monthlyRequests: w.monthlyRequests,
            inputTokens: w.inputTokens,
            outputTokens: w.outputTokens,
            taskType: w.taskType,
            quality: w.quality,
            repeatedPrefixPct: w.repeatedPrefixPct,
            batchEligiblePct: w.batchEligiblePct,
          })),
        }),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (!res.ok || !data || !data.ok) {
        setError(
          (data && !data.ok && data.message) ||
            "We couldn't save your report. Please try again in a moment.",
        );
        return;
      }
      const url = new URL(data.url, window.location.origin).toString();
      const copied = await copy(url);
      setSaved({ signature, id: data.id, url, copied });
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={saving}
        aria-busy={saving}
        className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[#04120d] transition hover:bg-white disabled:cursor-wait disabled:opacity-70"
      >
        {saving ? "Saving your report…" : "Save & Copy Share Link"}
      </button>

      <div aria-live="polite" className="mt-3 text-sm">
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        {current && (
          <div className="space-y-1">
            <p className="text-accent">
              {current.copied
                ? "Link copied to your clipboard."
                : "Your report is saved. Copy the link below to share it."}
            </p>
            <p className="break-all">
              <a
                href={current.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-foreground underline decoration-accent/60 underline-offset-4 hover:text-accent"
              >
                {current.url}
              </a>
            </p>
            <p className="text-xs text-muted">
              Anyone with this link can view the workloads and savings. It never includes an email
              address or company name.
            </p>
          </div>
        )}
      </div>

      {current && <LeadCaptureForm key={current.id} reportId={current.id} />}
    </div>
  );
}
