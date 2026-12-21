/**
 * Shared constants for lead capture. Safe to import from client components:
 * nothing here touches the database, Resend or any secret.
 */

export const SPEND_BANDS = [
  { value: "under_100", label: "Under $100 / month" },
  { value: "100_1k", label: "$100 to $1,000 / month" },
  { value: "1k_10k", label: "$1,000 to $10,000 / month" },
  { value: "10k_50k", label: "$10,000 to $50,000 / month" },
  { value: "over_50k", label: "Over $50,000 / month" },
  { value: "not_sure", label: "Not sure yet" },
] as const;

export type SpendBand = (typeof SPEND_BANDS)[number]["value"];

/** The fixed allowlist the API accepts. Anything else is rejected. */
export const SPEND_BAND_VALUES = SPEND_BANDS.map((b) => b.value) as [SpendBand, ...SpendBand[]];

export const LEAD_LIMITS = { email: 254, company: 100, role: 100 } as const;

/** Largest accepted POST body for /api/leads. A normal submission is under 500 bytes. */
export const MAX_LEAD_BODY_BYTES = 4 * 1024;

/** Submissions per IP per window. Process-local (see the route's notes). */
export const LEAD_RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 } as const;

/** Submissions per report per window, so one report cannot be used to mail many addresses. */
export const LEAD_REPORT_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 } as const;
