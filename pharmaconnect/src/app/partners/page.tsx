import type { Metadata } from "next";
import PartnersView from "./PartnersView";

export const metadata: Metadata = {
  title: "Partners & Integrations — PharmaConnect",
  description:
    "Organizations working with PharmaConnect to keep medicine availability visible across Nepal — pharmacy chains, NGOs, and technology partners.",
  alternates: { canonical: "/partners" },
  openGraph: {
    title: "Partners & Integrations — PharmaConnect",
    description: "Who we work with across the Nepal pharmacy network.",
    type: "website",
  },
};

export default function PartnersPage() {
  return <PartnersView />;
}
