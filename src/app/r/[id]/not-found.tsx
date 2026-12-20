import Link from "next/link";

export default function ReportNotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-accent">Report not found</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">We couldn&apos;t find that report</h1>
      <p className="mx-auto mt-3 max-w-md leading-7 text-muted">
        The link may be mistyped or incomplete. You can run a fresh analysis of your own LLM spend in
        about a minute.
      </p>
      <Link
        href="/analyze"
        className="mt-6 inline-flex rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[#04120d] transition hover:bg-white"
      >
        Analyze my spend
      </Link>
    </div>
  );
}
