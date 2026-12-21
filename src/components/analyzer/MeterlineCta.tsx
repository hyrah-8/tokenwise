import { getMeterlineContactUrl } from "@/lib/contact";

/**
 * Shown only when genuine savings (changes the customer controls, not
 * Meterline's own discount) reach the "high" band, $1,000/month or more.
 * The link comes from NEXT_PUBLIC_METERLINE_CONTACT_URL; if it is not set,
 * the message shows without a button rather than pointing at an invented URL.
 */
export function MeterlineCta() {
  const href = getMeterlineContactUrl();
  return (
    <aside
      aria-labelledby="meterline-cta-title"
      className="mt-5 rounded-xl border border-accent/40 bg-accent/10 p-4 sm:p-5"
    >
      <h3 id="meterline-cta-title" className="font-semibold">
        Savings this size are worth a conversation
      </h3>
      <p className="mt-1 text-sm leading-6 text-muted">
        Meterline can walk through these numbers with you, check them against your real traffic, and
        look at committed-capacity pricing.
      </p>
      {href ? (
        <a
          href={href}
          {...(href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="mt-3 inline-flex items-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[#04120d] transition hover:bg-white"
        >
          Talk to Meterline
        </a>
      ) : null}
    </aside>
  );
}
