import { formatMoney, type Report } from "@/lib/engine";
import { getMeterlineContactUrl } from "@/lib/contact";

/**
 * Report email, sent through Resend.
 *
 * Server-only: reads RESEND_API_KEY, so import it only from route handlers.
 * The Resend SDK is imported lazily so importing this file (tests, builds)
 * never needs the key.
 *
 * Every number comes from the stored report snapshot, never from the browser.
 */

export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailConfigError";
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Public site origin used to build the report link. Localhost is allowed outside production only. */
export function resolveSiteUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  const value = raw?.trim();
  if (!value) {
    if (nodeEnv === "production") {
      throw new EmailConfigError("NEXT_PUBLIC_SITE_URL is not set");
    }
    return "http://localhost:3000";
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new EmailConfigError("NEXT_PUBLIC_SITE_URL is not a valid URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new EmailConfigError("NEXT_PUBLIC_SITE_URL must be http(s)");
  }
  return url.origin;
}

export interface ReportEmailInput {
  to: string;
  company: string | null;
  reportId: string;
  report: Report;
}

export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

export function buildReportEmail(
  input: ReportEmailInput,
  opts: { siteUrl: string; contactUrl: string | null },
): BuiltEmail {
  const { totals } = input.report;
  const reportUrl = `${opts.siteUrl}/r/${input.reportId}`;
  const showMeterline = totals.band === "high" && opts.contactUrl !== null;

  const rows: Array<[string, string]> = [
    ["Spend today", `${formatMoney(totals.currentMonthly)} / month`],
    ["Optimised spend", `${formatMoney(totals.optimizedMonthly)} / month`],
    ["Monthly savings", `${formatMoney(totals.monthlySavings)} / month`],
    ["Annual savings", `${formatMoney(totals.annualSavings)} / year`],
  ];

  const honesty = totals.efficient
    ? "Good news: you are already running efficiently. The changes you control would save only a small share of your spend, and most of the saving shown is Meterline's committed-capacity discount, which is a pricing offer, not an efficiency gain."
    : `Of the monthly savings, ${formatMoney(totals.optimizationSavings)} comes from changes you make and ${formatMoney(totals.meterlineSavings)} from Meterline's committed-capacity discount.`;

  const meterline = showMeterline
    ? "Savings at this level are worth a conversation. Meterline can walk through these numbers with you."
    : null;

  const disclaimer =
    "These figures are estimates from published list prices and stated assumptions. Test any change on your own prompts before switching models.";

  const greeting = input.company ? `Hi, here is the report for ${input.company}.` : "Hi,";
  const subject = "Your Tokenwise LLM cost report";

  const text = [
    greeting,
    "",
    "Your Tokenwise report is ready.",
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    honesty,
    "",
    `View your report: ${reportUrl}`,
    ...(meterline ? ["", meterline, `Talk to Meterline: ${opts.contactUrl}`] : []),
    "",
    disclaimer,
    "",
    "You are receiving this one email because you asked for your report. We have not added you to any marketing list.",
  ].join("\n");

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111827;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;padding:28px;">
<tr><td style="font-size:18px;font-weight:700;color:#047857;">Tokenwise</td></tr>
<tr><td style="padding-top:16px;font-size:16px;line-height:24px;">${e(greeting)}</td></tr>
<tr><td style="padding-top:8px;font-size:16px;line-height:24px;">Your Tokenwise report is ready.</td></tr>
<tr><td style="padding-top:16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;">
${rows
  .map(
    ([k, v]) =>
      `<tr><td style="padding:10px 14px;font-size:14px;color:#4b5563;border-bottom:1px solid #f3f4f6;">${e(k)}</td><td align="right" style="padding:10px 14px;font-size:15px;font-weight:600;border-bottom:1px solid #f3f4f6;">${e(v)}</td></tr>`,
  )
  .join("\n")}
</table></td></tr>
<tr><td style="padding-top:16px;font-size:14px;line-height:21px;color:#374151;">${e(honesty)}</td></tr>
<tr><td style="padding-top:20px;"><a href="${e(reportUrl)}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px;">View your report</a></td></tr>
<tr><td style="padding-top:8px;font-size:12px;color:#6b7280;word-break:break-all;">${e(reportUrl)}</td></tr>
${
  meterline
    ? `<tr><td style="padding-top:20px;font-size:14px;line-height:21px;color:#374151;">${e(meterline)} <a href="${e(opts.contactUrl as string)}" style="color:#047857;">Talk to Meterline</a></td></tr>`
    : ""
}
<tr><td style="padding-top:24px;font-size:12px;line-height:18px;color:#6b7280;">${e(disclaimer)}</td></tr>
<tr><td style="padding-top:8px;font-size:12px;line-height:18px;color:#6b7280;">You are receiving this one email because you asked for your report. We have not added you to any marketing list.</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, html, text };
}

/** Send the report email. Throws EmailConfigError if not configured, or Error if Resend rejects it. */
export async function sendReportEmail(input: ReportEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) throw new EmailConfigError("RESEND_API_KEY or RESEND_FROM_EMAIL is not set");

  const email = buildReportEmail(input, {
    siteUrl: resolveSiteUrl(),
    contactUrl: getMeterlineContactUrl(),
  });

  const { Resend } = await import("resend");
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to: input.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });

if (error) {
  const err = new Error("resend rejected the email");
  err.name = `ResendError:${error.name ?? "unknown"}`;
  throw err;
}
}
