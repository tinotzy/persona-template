import type { Metadata, Viewport } from "next";

import "@fontsource/archivo-black/400.css";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./globals.css";

import { MotionProvider } from "@/components/motion/motion-provider";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getDataset } from "@/lib/data/dataset";
import { SITE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: `${SITE.brand} — CapCut Templates & Alight Motion Presets`,
    template: `%s — ${SITE.brand}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.developer, url: SITE.repo }],
  creator: SITE.developer,
  publisher: SITE.brand,
  keywords: [...SITE.keywords],
  alternates: { canonical: "/" },
  category: "technology",
  openGraph: {
    type: "website",
    siteName: SITE.brand,
    title: `${SITE.brand} — CapCut Templates & Alight Motion Presets`,
    description: SITE.description,
    locale: SITE.locale,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.brand} — CapCut Templates & Alight Motion Presets`,
    description: SITE.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#FFD928",
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const dataset = await getDataset();

  return (
    <html lang={SITE.lang}>
      <body className="flex min-h-screen flex-col">
        <MotionProvider />
        <SiteHeader recordCount={dataset.meta.recordCount} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter
          recordCount={dataset.meta.recordCount}
          upstreamTotal={dataset.meta.upstreamTotal}
          capturedAt={dataset.meta.capturedAt}
        />
      </body>
    </html>
  );
}
