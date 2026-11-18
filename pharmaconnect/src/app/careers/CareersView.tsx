"use client";

import Link from "next/link";
import {
  Code2,
  Building2,
  Users,
  Heart,
  GraduationCap,
  Zap,
  ArrowRight,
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

interface Role {
  icon: LucideIcon;
  title: MessageKey;
  type: MessageKey;
  location: MessageKey;
  body: MessageKey;
}

const ROLES: Role[] = [
  {
    icon: Code2,
    title: "careers.jobFrontend",
    type: "careers.jobTypeFullTime",
    location: "careers.locationKathmandu",
    body: "careers.jobFrontendBody",
  },
  {
    icon: Building2,
    title: "careers.jobPharmacyOps",
    type: "careers.jobTypeFullTime",
    location: "careers.locationNationwide",
    body: "careers.jobPharmacyOpsBody",
  },
  {
    icon: Users,
    title: "careers.jobCommunity",
    type: "careers.jobTypeFullTime",
    location: "careers.locationKathmandu",
    body: "careers.jobCommunityBody",
  },
];

const BENEFITS: { icon: LucideIcon; title: MessageKey; body: MessageKey }[] = [
  { icon: Heart, title: "careers.benefitImpact", body: "careers.benefitImpactBody" },
  { icon: GraduationCap, title: "careers.benefitTraining", body: "careers.benefitTrainingBody" },
  { icon: Zap, title: "careers.benefitGrowth", body: "careers.benefitGrowthBody" },
];

function RoleCard({ role }: { role: Role }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent shrink-0 mb-4">
        <role.icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-fg">{t(role.title)}</h3>
      <dl className="mt-3 grid gap-1 text-sm text-fg-muted sm:grid-cols-2">
        <dt className="font-semibold text-fg">{t(role.type)}</dt>
        <dd>{t(role.location)}</dd>
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-fg-muted line-clamp-4">{t(role.body)}</p>
      <Link
        href="mailto:careers@pharmaconnect.com.np"
        className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        {t("careers.apply")}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}

export default function CareersView() {
  const { t } = useLocale();

  return (
    <div>
      <PageHero
        icon={Users}
        badge={t("careers.badge")}
        title={t("careers.title")}
        subtitle={t("careers.subtitle")}
      />

      {/* Why us */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("careers.cultureEyebrow")}
              title={t("careers.cultureTitle")}
              description={t("careers.cultureBody")}
              align="center"
              className="mx-auto max-w-3xl"
            />
          </Reveal>
        </Container>
      </Section>

      {/* Open roles */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("careers.jobsEyebrow")}
              title={t("careers.jobsTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {ROLES.map((role) => (
              <Reveal key={role.title} className="h-full">
                <RoleCard role={role} />
              </Reveal>
            ))}
          </div>
          <p className="mt-8 text-center text-sm text-fg-muted">
            No role that fits?{" "}
            <Link
              href="mailto:careers@pharmaconnect.com.np"
              className="text-accent font-semibold hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              Say hello anyway.
            </Link>
          </p>
        </Container>
      </Section>

      {/* Benefits */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("careers.benefitsEyebrow")}
              title={t("careers.benefitsTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <Reveal key={title} className="h-full">
                <Card variant="muted" className="h-full p-6 sm:p-8 text-center">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent mb-4">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-fg">{t(title)}</h3>
                  <p className="mt-2 text-sm text-fg-muted line-clamp-3">{t(body)}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand
        title={t("careers.applyTitle")}
        body={t("careers.applyBody")}
        primary={{
          href: "mailto:careers@pharmaconnect.com.np",
          label: t("careers.apply"),
        }}
        secondary={{
          href: "/",
          label: t("details.findNow"),
        }}
      />
    </div>
  );
}
