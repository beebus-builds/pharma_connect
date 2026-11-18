"use client";

import {
  BookOpen,
  Clock,
  MapPin,
  ShieldCheck,
  Stethoscope,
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
import Link from "next/link";

interface Article {
  icon: LucideIcon;
  title: MessageKey;
  body: MessageKey;
  date: string;
  readMore: MessageKey;
}

const FEATURED: Article = {
  icon: Stethoscope,
  title: "blog.featuredTitle",
  body: "blog.featuredBody",
  date: "Oct 14, 2026",
  readMore: "blog.featuredRead",
};

const LATEST: Article[] = [
  {
    icon: MapPin,
    title: "blog.latest1Title",
    body: "blog.latest1Body",
    date: "Oct 10, 2026",
    readMore: "blog.featuredRead",
  },
  {
    icon: ShieldCheck,
    title: "blog.latest2Title",
    body: "blog.latest2Body",
    date: "Oct 3, 2026",
    readMore: "blog.featuredRead",
  },
  {
    icon: Clock,
    title: "blog.latest3Title",
    body: "blog.latest3Body",
    date: "Sep 26, 2026",
    readMore: "blog.featuredRead",
  },
];

const TOPICS: { title: MessageKey; body: MessageKey }[] = [
  { title: "blog.topicAvailability", body: "blog.topicAvailabilityBody" },
  { title: "blog.topicPharmacies", body: "blog.topicPharmaciesBody" },
  { title: "blog.topicPublicHealth", body: "blog.topicPublicHealthBody" },
];

function ArticleCard({ article }: { article: Article }) {
  const { t } = useLocale();
  return (
    <Card className="h-full flex flex-col p-6 sm:p-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent shrink-0">
        <article.icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <time className="mt-4 block text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
        {article.date}
      </time>
      <h3 className="mt-2 font-display text-base font-semibold text-fg">{t(article.title)}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-fg-muted line-clamp-3">
        {t(article.body)}
      </p>
      <Link
        href="#"
        className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        {t(article.readMore)}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}

export default function BlogView() {
  const { t } = useLocale();

  return (
    <div>
      <PageHero
        icon={BookOpen}
        badge={t("blog.badge")}
        title={t("blog.title")}
        subtitle={t("blog.subtitle")}
      />

      {/* Featured story */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("blog.featuredEyebrow")}
              title={t("blog.featuredTitle")}
              description={t("blog.featuredBody")}
              align="center"
              className="mx-auto max-w-3xl"
            />
          </Reveal>
          <div className="mt-12 grid max-w-4xl mx-auto gap-0 sm:gap-6 lg:grid-cols-2">
            <Reveal className="h-full">
              <ArticleCard article={FEATURED} />
            </Reveal>
          </div>
        </Container>
      </Section>

      {/* Latest stories */}
      <Section className="border-y border-line bg-surface-sunken">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("blog.latestEyebrow")}
              title={t("blog.latestTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {LATEST.map((article) => (
              <Reveal key={article.title} className="h-full">
                <ArticleCard article={article} />
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      {/* Topics */}
      <Section>
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow={t("blog.topicsEyebrow")}
              title={t("blog.topicsTitle")}
            />
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {TOPICS.map(({ title, body }) => (
              <Reveal key={title} className="h-full">
                <Card variant="muted" className="h-full p-6 sm:p-8 text-center">
                  <h3 className="font-display text-lg font-semibold text-fg">{t(title)}</h3>
                  <p className="mt-2 text-sm text-fg-muted line-clamp-2">{t(body)}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand
        title={t("blog.newsletterTitle")}
        body={t("blog.newsletterBody")}
        primary={{
          href: "/",
          label: t("details.findNow"),
        }}
        secondary={{
          href: "/contact",
          label: t("nav.contact"),
        }}
      />
    </div>
  );
}
