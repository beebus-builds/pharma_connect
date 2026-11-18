import type { Metadata } from "next";
import CareersView from "./CareersView";

export const metadata: Metadata = {
  title: "Careers — PharmaConnect",
  description:
    "Join the PharmaConnect team. We're hiring across product, engineering, pharmacy operations, and community outreach in Nepal.",
  alternates: { canonical: "/careers" },
  openGraph: {
    title: "Careers — PharmaConnect",
    description: "Build the shared shelf for Nepal with us.",
    type: "website",
  },
};

export default function CareersPage() {
  return <CareersView />;
}
