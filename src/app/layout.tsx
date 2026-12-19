import type { Metadata, Viewport } from "next";
import "./globals.css";
import { publicBaseUrl } from "@/lib/seo";
import { Suspense } from "react";
import { FormMemory } from "@/components/forms/FormMemory";
import { getSession } from "@/lib/auth";
import { dirFor, getDictionary } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCookieLocale } from "@/lib/i18n";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme, themeAttr } from "@/lib/theme/theme";
import { MOTION_COOKIE, TEXT_COOKIE, parseMotion, parseTextSize } from "@/lib/preferences";

export const metadata: Metadata = {
  title: { default: "Performance360", template: "%s · Performance360" },
  description: "Athletic performance management for coaches, practitioners and athletes.",
  metadataBase: new URL(publicBaseUrl()),
  // The share image is src/app/opengraph-image.png (1200×630), picked up for every page.
  openGraph: {
    type: "website",
    siteName: "Performance360",
    title: "Performance360",
    description: "Athletic performance management for coaches, practitioners and athletes.",
    locale: "en_US",
    alternateLocale: ["he_IL"],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f6f4" }, { media: "(prefers-color-scheme: dark)", color: "#0b0f0d" }],
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = isSupabaseConfigured ? (await getSession()).locale : await getCookieLocale();
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const textSize = parseTextSize(jar.get(TEXT_COOKIE)?.value);
  const motion = parseMotion(jar.get(MOTION_COOKIE)?.value);
  return (
    <html lang={locale} dir={dirFor(locale)} data-theme={themeAttr(theme)} data-text={textSize} data-motion={motion}>
      <body className="min-h-dvh">
        {/* Keyboard users can jump past the navigation; visible only while focused. */}
        <a href="#main-content" style={{ margin: 0 }} className="sr-only start-0 top-0 z-50 rounded-xl bg-surface text-sm font-medium text-brand-800 shadow focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:px-4 focus:py-2">
          {getDictionary(locale).legal.skipToContent}
        </a>
        {children}
        {/* Puts typed values back when a form submission fails (passwords and codes are never kept). */}
        <Suspense fallback={null}><FormMemory /></Suspense>
      </body>
    </html>
  );
}
