import Link from "next/link";

export const metadata = { title: "Analyze your LLM spend — Tokenwise" };

// Placeholder so landing-page CTAs don't 404. The workload form lands here next.
export default function AnalyzePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-5 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Workload form coming next</h1>
      <p className="mt-4 text-muted">
        This is where you will describe your workload and get your savings report.
      </p>
      <Link href="/" className="mt-8 text-accent underline underline-offset-4">
        Back to home
      </Link>
    </main>
  );
}
