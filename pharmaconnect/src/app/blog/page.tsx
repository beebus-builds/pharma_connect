import type { Metadata } from "next";
import BlogView from "./BlogView";

export const metadata: Metadata = {
  title: "News & Stories — PharmaConnect",
  description:
    "Product updates, pharmacy stories, and public-health notes from the PharmaConnect network in Nepal.",
  alternates: { canonical: "/blog" },
  openGraph: {
    title: "News & Stories — PharmaConnect",
    description: "Read what's happening across the PharmaConnect network in Nepal.",
    type: "website",
  },
};

export default function BlogPage() {
  return <BlogView />;
}
