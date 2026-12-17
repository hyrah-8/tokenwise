import { Nav } from "@/components/landing/Nav";
import { Hero } from "@/components/landing/Hero";
import {
  HowItWorks,
  Levers,
  Trust,
  Faq,
  FinalCta,
} from "@/components/landing/Sections";
import { Footer } from "@/components/landing/Footer";

export default function Home() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-[#04120d]"
      >
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Levers />
        <Trust />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
