"use client";

import Link from "next/link";
import {
  Newspaper,
  Globe,
  Download,
  type LucideIcon,
} from "lucide-react";
import { Container, Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { PageHero } from "@/components/PageHero";
import { CtaBand } from "@/components/CtaBand";
import { useLocale } from "@/components/LocaleProvider";
import type { MessageKey } from "@/lib/i18n";

interface Release {
  title: MessageKey;
  body: MessageKey;
  date: MessageKey;
}

const RELEASES: Release[] = [
  { title: "press.release1Title", body: "press.release1Body", date: "press.release1Date" },
  { title: "press.release2Title", body: "press.release2Body", date: "press.release2Date" },
];

interface Coverage {
  outlet: MessageKey;
  title: MessageKey;
}

const COVERAGE: Coverage[] = [
  { outlet: "press.coverage1Outlet", title: "press.coverage1Title" },
  { outlet: "press.coverage2Outlet", title: "press.coverage2Title" },
  { outlet: "press.coverage3Outlet", title: "press.coverage3Title" },
];

function ReleaseCard({ release }: { release: Release }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <time className="block text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
        {t(release.date)}
      </time>
      <h3 className="mt-2 font-display text-lg font-semibold text-fg">{t(release.title)}</h3>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted line-clamp-3">{t(release.body)}</p>
    </Card>
  );
}

function CoverageCard({ coverage }: { coverage: Coverage }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <div className="flex items-center gap-2 mb-3">
        <Globe className="h-4 w-4 opacity-60" aria-hidden="true" />
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
          {t(coverage.outlet)}
        </span>
      </div>
      <h3 className="font-display text-lg font-semibold text-fg">{t(coverage.title)}</h3>
    </Card>
  );
}

export default function PressView() {
  const { t } = useLocale();

  return (
    <div>
      <PageHero
        icon={Newspaper}
        badge={t("press.badge")}
        title={t("press.title")}
        subtitle={t("press.subtitle")}
      />

      {/* Press releases */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("press.releasesEyebrow")}
              title={t("press.releasesTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {RELEASES.map((release) => (
              <Reveal key={release.title} className="h-full">
                <ReleaseCard release={release} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      {/* Coverage */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("press.coverageEyebrow")}
              title={t("press.coverageTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {COVERAGE.map((coverage) => (
              <Reveal key={coverage.title} className="h-full">
                <CoverageCard coverage={coverage} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      {/* Media kit */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("press.kitEyebrow")}
              title={t("press.kitTitle")}
              description={t("press.kitBody")}
            />
          </Reveal>
          <div className="mt-10 flex max-w-md flex-col gap-3">
            <Card variant="outline" className="h-full p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-accent" aria-hidden="true" />
                <Link
                  href="#"
                  className="font-semibold text-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  {t("press.kitDownload")}
                </Link>
              </div>
              <p className="mt-3 text-sm text-fg-muted">
                Brand assets, screenshots, and the one-pager. Free to reuse with attribution.
              </p>
            </Card>
          </div>
        </Container>
      </Section>

      <CtaBand
        title={t("press.contactTitle")}
        body={t("press.contactBody")}
        primary={{
          href: "mailto:press@pharmaconnect.com.np",
          label: t("nav.contact"),
        }}
        secondary={{
          href: "/",
          label: t("details.findNow"),
        }}
      />
    </div>
  );
}
