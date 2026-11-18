import type { Metadata } from "next";
import PressView from "./PressView";

export const metadata: Metadata = {
  title: "Press & Media — PharmaConnect",
  description:
    "Recent coverage, press releases, and media assets for journalists writing about PharmaConnect in Nepal.",
  alternates: { canonical: "/press" },
  openGraph: {
    title: "Press & Media — PharmaConnect",
    description: "Press releases, news coverage, and media kit for PharmaConnect.",
    type: "website",
  },
};

export default function PressPage() {
  return <PressView />;
}
