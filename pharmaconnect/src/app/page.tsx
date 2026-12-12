import type { Metadata } from "next";
import { Suspense } from "react";
import PatientChatHome from "@/components/PatientChatHome";
import { Container } from "@/components/ui/Container";
import { translate, type MessageKey } from "@/lib/i18n";

/**
 * Patient homepage, server shell.
 *
 * The interactive chat + 3D results live in `PatientChatHome` (client),
 * but the direct-answer paragraph and FAQ below are server-rendered so
 * search engines and answer engines (AEO/GEO) can read them without
 * executing JavaScript. FAQPage structured data mirrors the visible
 * questions exactly. The FAQ copy comes from the same i18n keys the old
 * homepage accordion used — English here because crawlers index English
 * first; the interactive UI around it remains fully bilingual.
 */

export const metadata: Metadata = {
  title: "Find Medicines Near You in Nepal — Live Pharmacy Stock",
  description:
    "Ask in the chat which medicine you need. PharmaConnect shows live stock, quantity, price and distance at verified pharmacies near you across Nepal — on a 3D map, free for every patient.",
  keywords: [
    "pharmacy near me Nepal",
    "medicine availability Nepal",
    "aushadhi pasal near me",
    "verified pharmacy Nepal",
    "find medicine Kathmandu Pokhara Biratnagar",
    "Paracetamol near me Nepal",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    title: "PharmaConnect — Find Medicines Near You in Nepal",
    description:
      "Live stock at verified pharmacies near you, shown on a 3D map with quantity and distance. Free for every patient.",
    url: "/",
  },
};

const FAQ_KEYS = ["details.faq1", "details.faq2", "details.faq3", "details.faq4", "details.faq5"] as const;

function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_KEYS.map((key) => ({
      "@type": "Question",
      name: translate("en", `${key}.q` as MessageKey),
      acceptedAnswer: {
        "@type": "Answer",
        text: translate("en", `${key}.a` as MessageKey),
      },
    })),
  };
}

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
        <PatientChatHome />
      </Suspense>

      {/* Direct-answer block + FAQ — server-rendered for SEO/AEO crawlers. */}
      <section aria-labelledby="home-faq-heading" className="border-t border-line bg-surface-sunken/60">
        <Container className="max-w-3xl py-12 sm:py-16">
          <h2 id="home-faq-heading" className="sr-only">
            {translate("en", "details.faqTitle")}
          </h2>
          <p className="border-l-2 border-accent pl-4 text-[0.9375rem] leading-relaxed text-fg-muted">
            {translate("en", "home.answerBlock")}
          </p>

          <p className="mt-10 font-display text-2xl font-semibold text-fg">
            {translate("en", "details.faqTitle")}
          </p>
          <div className="mt-5 space-y-2.5">
            {FAQ_KEYS.map((key) => (
              <details
                key={key}
                className="group rounded-2xl border border-line bg-surface px-4 py-3 shadow-card open:shadow-card-hover"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold text-fg marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring [&::-webkit-details-marker]:hidden">
                  {translate("en", `${key}.q` as MessageKey)}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">
                  {translate("en", `${key}.a` as MessageKey)}
                </p>
              </details>
            ))}
          </div>
        </Container>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd()).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
