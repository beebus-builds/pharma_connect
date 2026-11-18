"use client";

import Link from "next/link";
import {
  ShieldCheck,
  Server,
  Store,
  HandHelping,
  Mail,
  Rocket,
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

interface Partner {
  icon: LucideIcon;
  title: MessageKey;
  body: MessageKey;
}

const PARTNERS: Partner[] = [
  {
    icon: Server,
    title: "partners.techTitle",
    body: "partners.techBody",
  },
  {
    icon: Store,
    title: "partners.chainsTitle",
    body: "partners.chainsBody",
  },
  {
    icon: HandHelping,
    title: "partners.ngoTitle",
    body: "partners.ngoBody",
  },
];

const STEPS: { icon: LucideIcon; title: MessageKey; body: MessageKey }[] = [
  { icon: Mail, title: "partners.step1Title", body: "partners.step1Body" },
  { icon: ShieldCheck, title: "partners.step2Title", body: "partners.step2Body" },
  { icon: Rocket, title: "partners.step3Title", body: "partners.step3Body" },
];

function PartnerCard({ partner }: { partner: Partner }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent shrink-0 mb-4">
        <partner.icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-semibold text-fg">{t(partner.title)}</h3>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted line-clamp-3">{t(partner.body)}</p>
    </Card>
  );
}

function StepCard({ step }: { step: { icon: LucideIcon; title: MessageKey; body: MessageKey } }) {
  const { t } = useLocale();
  return (
    <Card className="h-full p-6 sm:p-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent shrink-0 mb-4">
        <step.icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-fg">{t(step.title)}</h3>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted line-clamp-3">{t(step.body)}</p>
    </Card>
  );
}

export default function PartnersView() {
  const { t } = useLocale();

  return (
    <div>
      <PageHero
        icon={HandHelping}
        badge={t("partners.badge")}
        title={t("partners.title")}
        subtitle={t("partners.subtitle")}
      />

      {/* Why partner */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("partners.whyEyebrow")}
              title={t("partners.whyTitle")}
              description={t("partners.whyBody")}
              align="center"
              className="mx-auto max-w-3xl"
            />
          </Reveal>
        </Container>
      </Section>

      {/* Partner types */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading eyebrow={t("partners.techEyebrow")} title={t("partners.techTitle")} />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {PARTNERS.map((partner) => (
              <Reveal key={partner.title} className="h-full">
                <PartnerCard partner={partner} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      {/* How it works */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("partners.howEyebrow")}
              title={t("partners.howTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {STEPS.map((step) => (
              <Reveal key={step.title} className="h-full">
                <StepCard step={step} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand
        title={t("partners.becomeTitle")}
        body={t("partners.becomeBody")}
        primary={{
          href: "/contact",
          label: t("nav.contact"),
        }}
        secondary={{
          href: "/pricing",
          label: t("nav.pricing"),
        }}
      />
    </div>
  );
}
