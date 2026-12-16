import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource/fragment-mono/400.css";
import "./globals.css";
import "./tracker.css";
import "./daily.css";
import "./inbox.css";
import "./navigation.css";
import "./jobs/search.css";
import "./discovery.css";
import "./pay.css";
import "./identity.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_THEME_COLOR, SITE_TITLE, SITE_URL } from "@/lib/site";
import { SiteAnalytics } from "./components/SiteAnalytics";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: "jobs",
  formatDetection: { telephone: false, address: false, email: false },
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png", sizes: "64x64" }],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Timley internships and new-grad job index" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: SITE_THEME_COLOR,
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
