"use client";

import Link from "next/link";
import {
  Code2,
  Key,
  Terminal,
  Library,
  Store,
  ShieldAlert,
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

interface Endpoint {
  icon: LucideIcon;
  title: MessageKey;
  path: string;
}

const ENDPOINTS: Endpoint[] = [
  { icon: Code2, title: "developers.endpointSearch", path: "GET /api/v1/search" },
  { icon: Terminal, title: "developers.endpointStock", path: "GET /api/v1/stock" },
  { icon: Store, title: "developers.endpointStorefront", path: "GET /api/v1/storefront/:id" },
  { icon: Library, title: "developers.sdksTitle", path: "Python · JavaScript · Go" },
];

function EndpointCard({ endpoint }: { endpoint: Endpoint }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent shrink-0 mb-4">
        <endpoint.icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-fg">{t(endpoint.title)}</h3>
      <p className="mt-2 tabular text-sm font-mono text-fg-muted">{endpoint.path}</p>
    </Card>
  );
}

export default function DevelopersView() {
  const { t } = useLocale();

  return (
    <div>
      <PageHero
        icon={Code2}
        badge={t("developers.badge")}
        title={t("developers.title")}
        subtitle={t("developers.subtitle")}
      />

      {/* Overview */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("developers.overviewEyebrow")}
              title={t("developers.overviewTitle")}
              description={t("developers.overviewBody")}
              align="center"
              className="mx-auto max-w-3xl"
            />
          </Reveal>
        </Container>
      </Section>

      {/* Authentication */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("developers.authEyebrow")}
              title={t("developers.authTitle")}
            />
          </Reveal>
          <Card className="mt-10 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <Key className="h-5 w-5 shrink-0 text-accent mt-0.5" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-fg-muted">{t("developers.authBody")}</p>
            </div>
            <div className="mt-5 flex items-center gap-3">
              <ShieldAlert className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
              <span className="text-sm text-fg-muted">
                100 requests per minute per IP. Higher tiers on request.
              </span>
            </div>
          </Card>
        </Container>
      </Section>

      {/* Endpoints */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("developers.endpointsEyebrow")}
              title={t("developers.endpointsTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ENDPOINTS.map((endpoint) => (
              <Reveal key={endpoint.title} className="h-full">
                <EndpointCard endpoint={endpoint} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand
        title={t("developers.sdksTitle")}
        body={t("developers.sdksBody")}
        primary={{
          href: "/register",
          label: t("nav.signup"),
        }}
        secondary={{
          href: "/",
          label: t("details.findNow"),
        }}
      />
    </div>
  );
}
