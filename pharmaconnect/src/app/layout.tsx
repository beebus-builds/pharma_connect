import type { Metadata, Viewport } from "next";
import { Fraunces, Mukta, Noto_Serif_Devanagari, Public_Sans } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageWrapper from "@/components/PageWrapper";
import OfflineManager from "@/components/OfflineManager";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { getSiteUrl } from "@/lib/seo";

const siteUrl = getSiteUrl();

// Sitewide structured data (SEO/AEO/GEO): the platform identity, its SearchAction
// (the homepage resolves ?q= deep links), and Nepal geo coverage for crawlers
// and answer engines. Page-level schemas (FAQPage, ItemList) live on their pages.
const ORG_ID = `${siteUrl}/#organization`;
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: "PharmaConnect",
      alternateName: "PharmaConnect Nepal",
      inLanguage: ["en", "ne"],
      publisher: { "@id": ORG_ID },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${siteUrl}/?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Organization",
      "@id": ORG_ID,
      name: "PharmaConnect",
      url: `${siteUrl}/`,
      logo: `${siteUrl}/icon.svg`,
      description:
        "Nepal's medicine-availability platform: live stock at verified pharmacies near you, shown on a 3D map with quantity and distance. Free for patients.",
      areaServed: [
        { "@type": "Country", name: "Nepal" },
        { "@type": "City", name: "Kathmandu" },
        { "@type": "City", name: "Lalitpur" },
        { "@type": "City", name: "Bhaktapur" },
        { "@type": "City", name: "Pokhara" },
        { "@type": "City", name: "Biratnagar" },
        { "@type": "City", name: "Birgunj" },
        { "@type": "City", name: "Chitwan" },
        { "@type": "City", name: "Dharan" },
        { "@type": "City", name: "Nepalgunj" },
        { "@type": "City", name: "Dhangadhi" },
      ],
      address: {
        "@type": "PostalAddress",
        addressLocality: "Kathmandu",
        addressCountry: "NP",
      },
      geo: { "@type": "GeoCoordinates", latitude: 27.7172, longitude: 85.324 },
      email: "support@pharmaconnect.com.np",
    },
  ],
};

const display = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
  // Optical sizing is what makes Fraunces look right at 44px and at 14px;
  // without it the hero headline renders noticeably heavier than the design.
  axes: ["SOFT", "WONK"],
});

const sans = Public_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

// Devanagari faces, applied only under <html lang="ne"> (see globals.css).
// Mukta covers both Devanagari and Latin, so mixed strings (a medicine name
// inside a Nepali sentence) stay in one family. The serif is the display
// counterpart of Fraunces for Nepali headlines.
const sansNe = Mukta({
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans-ne",
});

const displayNe = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-display-ne",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  manifest: "/manifest.webmanifest",
  applicationName: "PharmaConnect",
  appleWebApp: {
    capable: true,
    title: "PharmaConnect",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  title: {
    default: "PharmaConnect - Find Medicines Near You",
    template: "%s | PharmaConnect",
  },
  description:
    "Nepal's platform to search medicines and find the nearest pharmacy with stock in hand.",
  keywords: [
    "pharmacy near me Nepal",
    "medicine availability Nepal",
    "aushadhi pasal",
    "verified pharmacy Nepal",
    "find medicine Kathmandu",
    "PharmaConnect",
  ],
  other: {
    "geo.region": "NP",
    "geo.placename": "Nepal",
    "geo.position": "27.7172;85.3240",
    ICBM: "27.7172, 85.3240",
  },
  alternates: { canonical: siteUrl },
  openGraph: {
    type: "website",
    siteName: "PharmaConnect",
    title: "PharmaConnect - Find Medicines Near You",
    description: "Search medicines and find the nearest pharmacy with stock in hand across Nepal.",
    url: siteUrl,
  },
  twitter: {
    card: "summary",
    title: "PharmaConnect - Find Medicines Near You",
    description: "Search medicines and find the nearest pharmacy with stock in hand across Nepal.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Pinch-zoom stays available: this is a utility people read at arm's length.
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f13" },
  ],
  colorScheme: "light dark",
};

/**
 * Applies the stored theme before first paint.
 *
 * `ThemeProvider` runs in an effect, which meant every cold load painted the
 * light theme first and then snapped to dark — a full-page flash for anyone who
 * had chosen dark. This inline script is the standard fix: it runs during HTML
 * parsing, before the browser paints anything.
 */
const themeScript = `(function(){try{var s=localStorage.getItem('theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;var t=s==='dark'||s==='light'?s:(d?'dark':'light');document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${display.variable} ${sans.variable} ${sansNe.variable} ${displayNe.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-fg antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
        <Providers>
          <Navbar />
          <main id="main-content" className="min-h-[60vh] focus:outline-none" tabIndex={-1}>
            <PageWrapper>
              <ErrorBoundary>{children}</ErrorBoundary>
            </PageWrapper>
          </main>
          <Footer />
          <OfflineManager />
        </Providers>
      </body>
    </html>
  );
}
