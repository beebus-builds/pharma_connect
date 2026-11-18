import type { Metadata } from "next";
import DevelopersView from "./DevelopersView";

export const metadata: Metadata = {
  title: "API & Developers — PharmaConnect",
  description:
    "Programmatic access to medicine availability across Nepal's pharmacy network — for researchers, apps, and integrations.",
  alternates: { canonical: "/developers" },
  openGraph: {
    title: "API & Developers — PharmaConnect",
    description: "Build with the PharmaConnect availability API.",
    type: "website",
  },
};

export default function DevelopersPage() {
  return <DevelopersView />;
}
