"use client";

import Link from "next/link";
import { PhoneCall, Mail, Pill } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { useLocale } from "@/components/LocaleProvider";

/**
 * The footer is for useful secondary destinations, not a second copy of the
 * navigation. Company pages remain available, but they no longer compete with
 * the tasks people need to complete on a medicine-availability site.
 */
const LINK_GROUPS = [
  {
    headingKey: "footer.quickLinks" as const,
    links: [
      { href: "/", labelKey: "nav.findMedicines" as const },
      { href: "/medicines", labelKey: "footer.browseCatalog" as const },
      { href: "/pharmacies", labelKey: "nav.pharmacies" as const },
      { href: "/essential-medicines", labelKey: "nav.essentialMedicines" as const },
      { href: "/how-it-works", labelKey: "nav.howItWorks" as const },
      { href: "/emergency", labelKey: "nav.emergency" as const },
      { href: "/help", labelKey: "nav.help" as const },
    ],
  },
  {
    headingKey: "footer.account" as const,
    links: [
      { href: "/login", labelKey: "footer.userLogin" as const },
      { href: "/register?role=PATIENT", labelKey: "footer.patientSignup" as const },
      { href: "/register?role=PHARMACY", labelKey: "footer.joinPharmacy" as const },
      { href: "/for-pharmacies", labelKey: "nav.forPharmacies" as const },
      { href: "/pricing", labelKey: "nav.pricing" as const },
    ],
  },
];

export default function Footer() {
  const { t } = useLocale();

  return (
    <footer className="mt-auto border-t border-line bg-surface-sunken transition-colors duration-300">
      <Container className="pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-12">
        <div className="grid gap-9 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-5 lg:col-span-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg">
                <Pill className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-semibold text-fg">PharmaConnect</span>
            </Link>
            <p className="lede mt-4 max-w-md text-sm text-fg-muted">{t("footer.tagline")}</p>
          </div>

          {LINK_GROUPS.map((group) => (
            <nav
              key={group.headingKey}
              aria-label={t(group.headingKey)}
              className="md:col-span-3 lg:col-span-2"
            >
              <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
                {t(group.headingKey)}
              </h2>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={`${group.headingKey}-${link.href}`}>
                    <Link
                      href={link.href}
                      className="inline-flex rounded text-sm text-fg-muted transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                    >
                      {t(link.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="md:col-span-12 lg:col-span-2">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
              {t("footer.contact")}
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href="tel:102"
                  className="inline-flex items-center gap-2 rounded font-semibold text-accent transition-colors hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("footer.ambulance")}
                </a>
              </li>
              <li>
                <a
                  href="mailto:support@pharmaconnect.com.np"
                  className="inline-flex items-center gap-2 rounded text-fg-muted transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  <Mail className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                  support@pharmaconnect.com.np
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center gap-4 border-t border-line pt-7 text-xs text-fg-subtle md:flex-row md:justify-between">
          <p>© {new Date().getFullYear()} PharmaConnect Nepal</p>
          <nav
            aria-label={t("footer.resources")}
            className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
          >
            <Link
              href="/privacy"
              className="rounded transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {t("footer.privacy")}
            </Link>
            <Link
              href="/terms"
              className="rounded transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {t("footer.terms")}
            </Link>
            <Link
              href="/safety"
              className="rounded transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {t("nav.safety")}
            </Link>
            <Link
              href="/trust"
              className="rounded transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {t("footer.trust")}
            </Link>
            <Link
              href="/help"
              className="rounded transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {t("footer.helpCenter")}
            </Link>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
