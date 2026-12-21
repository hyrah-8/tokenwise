"use client";

import { useRef, useState } from "react";
import { LEAD_LIMITS, SPEND_BANDS } from "@/lib/leads";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; email: string; already: boolean }
  | { kind: "error"; message: string };

type ApiResponse =
  | { ok: true; status: "sent" | "already_sent" | "in_progress" }
  | { ok: false; code?: string; message?: string };

type FieldErrors = { email?: string; band?: string };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass =
  "mt-1.5 h-11 w-full rounded-xl border border-line bg-surface-2/70 px-3 text-sm text-foreground placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-red-400";

/**
 * Collects an email for a report that has ALREADY been saved, and asks the
 * server to email the public link. Only the report id is sent, never totals:
 * the server reads the saved snapshot itself.
 */
export function LeadCaptureForm({ reportId }: { reportId: string }) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [band, setBand] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inFlight = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const bandRef = useRef<HTMLSelectElement>(null);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    const trimmed = email.trim();
    if (!trimmed) next.email = "Enter your email address.";
    else if (trimmed.length > LEAD_LIMITS.email || !EMAIL_SHAPE.test(trimmed))
      next.email = "Enter a valid email address.";
    if (!band) next.band = "Choose a monthly spend range.";
    return next;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return; // ignore double submits
    const found = validate();
    setErrors(found);
    if (found.email || found.band) {
      (found.email ? emailRef.current : bandRef.current)?.focus();
      return;
    }

    inFlight.current = true;
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          reportId,
          email: email.trim(),
          company: company.trim() || undefined,
          role: role.trim() || undefined,
          monthlySpendBand: band,
          website,
        }),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (res.ok && data && data.ok) {
        setStatus({ kind: "done", email: email.trim(), already: data.status === "already_sent" });
      } else {
        setStatus({
          kind: "error",
          message:
            (data && !data.ok && data.message) || "Something went wrong. Please try again in a moment.",
        });
      }
    } catch {
      setStatus({ kind: "error", message: "We couldn't reach the server. Check your connection and try again." });
    } finally {
      inFlight.current = false;
    }
  }

  if (status.kind === "done") {
    return (
      <div role="status" className="mt-5 rounded-xl border border-accent/40 bg-accent/10 p-4 text-sm">
        <p className="font-semibold text-accent">
          {status.already ? "This report was already emailed to you." : "Check your inbox."}
        </p>
        <p className="mt-1 leading-6 text-muted">
          {status.already ? "We sent it to " : "We sent your report link to "}
          <span className="break-all text-foreground">{status.email}</span>. It can take a minute, and
          it may land in spam.
        </p>
      </div>
    );
  }

  const sending = status.kind === "sending";

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="lead-title"
      className="mt-5 rounded-xl border border-line bg-surface-2/60 p-4 sm:p-5"
    >
      <h3 id="lead-title" className="font-semibold">
        Email me this report
      </h3>
      <p className="mt-1 text-sm leading-6 text-muted">
        We will send the report link once. We will not add you to any marketing list.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="lead-email" className="text-sm font-medium">
            Email address <span className="text-muted">(required)</span>
          </label>
          <input
            ref={emailRef}
            id="lead-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={LEAD_LIMITS.email}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "lead-email-error" : undefined}
            className={inputClass}
            placeholder="you@company.com"
          />
          {errors.email && (
            <p id="lead-email-error" className="mt-1 text-xs text-red-300">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="lead-company" className="text-sm font-medium">
            Company <span className="text-muted">(optional)</span>
          </label>
          <input
            id="lead-company"
            type="text"
            autoComplete="organization"
            maxLength={LEAD_LIMITS.company}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="lead-role" className="text-sm font-medium">
            Role <span className="text-muted">(optional)</span>
          </label>
          <input
            id="lead-role"
            type="text"
            autoComplete="organization-title"
            maxLength={LEAD_LIMITS.role}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="lead-band" className="text-sm font-medium">
            Monthly AI spend <span className="text-muted">(required)</span>
          </label>
          <select
            ref={bandRef}
            id="lead-band"
            value={band}
            onChange={(e) => setBand(e.target.value)}
            aria-invalid={errors.band ? true : undefined}
            aria-describedby={errors.band ? "lead-band-error" : undefined}
            className={inputClass}
          >
            <option value="">Choose a range</option>
            {SPEND_BANDS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
          {errors.band && (
            <p id="lead-band-error" className="mt-1 text-xs text-red-300">
              {errors.band}
            </p>
          )}
        </div>

        {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div aria-live="polite" className="mt-3 text-sm">
        {status.kind === "error" && (
          <p role="alert" className="text-red-300">
            {status.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={sending}
        aria-busy={sending}
        className="mt-3 inline-flex h-11 items-center justify-center rounded-full bg-accent px-6 text-sm font-semibold text-[#04120d] transition hover:bg-white disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? "Sending…" : status.kind === "error" ? "Try again" : "Email me the report"}
      </button>
    </form>
  );
}
