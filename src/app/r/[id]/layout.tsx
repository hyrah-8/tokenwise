import { Footer } from "@/components/landing/Footer";
import { Nav } from "@/components/landing/Nav";

/** Shared chrome for the public report page and its not-found view. */
export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main id="main">
        <div className="relative">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-accent/10 to-transparent"
          />
          <div className="relative mx-auto max-w-4xl px-5 pb-24 pt-12">{children}</div>
        </div>
      </main>
      <Footer />
    </>
  );
}