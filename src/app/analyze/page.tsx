import type { Metadata } from "next";
import { Analyzer } from "@/components/analyzer/Analyzer";
import { Footer } from "@/components/landing/Footer";
import { Nav } from "@/components/landing/Nav";

export const metadata: Metadata = {
  title: "Analyze your LLM spend — Tokenwise",
  description:
    "Describe your LLM workloads and find out what you could save with cheaper models, caching and batch pricing.",
};

export default function AnalyzePage() {
  return (
    <>
      <Nav />
      <main id="main">
        <Analyzer />
      </main>
      <Footer />
    </>
  );
}
