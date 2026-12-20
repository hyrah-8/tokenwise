import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostReport } from "@/components/analyzer/CostReport";
import { formatMoney, formatPct } from "@/lib/engine";
import { getReport } from "@/lib/reports";

type Props = { params: Promise<{ id: string }> };

const SITE = "Tokenwise";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  let stored = null;
  try {
    stored = await getReport(id);
  } catch {
    // A database error must never break the page head; fall back to generic tags.
  }

  // Shared links are unlisted: reachable by URL, kept out of search results.
  const robots = { index: false, follow: false };
  if (!stored) {
    return { title: `Report not found — ${SITE}`, robots };
  }

  const { totals } = stored.report;
  const title = `${formatMoney(totals.monthlySavings)}/month potential LLM savings — ${SITE} report`;
  const description =
    `This ${SITE} report estimates ${formatMoney(totals.monthlySavings)} per month ` +
    `(${formatPct(totals.savingsPct)}) in savings on ${formatMoney(totals.currentMonthly)} of monthly LLM spend. ` +
    `Estimates from official provider prices.`;

  return {
    title,
    description,
    robots,
    openGraph: { title, description, type: "website", siteName: SITE, url: `/r/${id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function PublicReportPage({ params }: Props) {
  // Route params are runtime data under Cache Components, so they are read inside Suspense.
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <SavedReport params={params} />
    </Suspense>
  );
}

async function SavedReport({ params }: Props) {
  const { id } = await params;
  const stored = await getReport(id);
  if (!stored) notFound();

  const saved = new Date(stored.createdAt).toLocaleDateString("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <>
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-accent">
          Shared Tokenwise report
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          What this stack could save on LLM spend
        </h1>
        <p className="mt-3 max-w-2xl leading-7 text-muted">
          Saved {saved}. Figures are estimates from official provider prices (all checked on or
          after {stored.catalogCheckedOn}) and show the numbers as they were calculated on that
          date. This page shows workloads and savings only.
        </p>
        <Link
          href="/analyze"
          className="mt-5 inline-flex rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[#04120d] transition hover:bg-white"
        >
          Analyze my own spend
        </Link>
      </header>

      <CostReport workloads={stored.workloads} report={stored.report} showShare={false} />
    </>
  );
}

function ReportSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading report" className="space-y-4">
      <div className="h-6 w-48 animate-pulse rounded bg-white/10" />
      <div className="h-10 w-3/4 animate-pulse rounded bg-white/10" />
      <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
    </div>
  );
}