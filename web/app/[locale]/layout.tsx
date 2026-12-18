import { notFound } from "next/navigation";
import Script from "next/script";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import "../globals.css";

// Umami analytics (cloud.umami.is) — cookieless, so no consent banner
// needed, and the free tier (100k events/mo) is far beyond pilot volume.
// Replaced Plausible before activation: Plausible turned out to be paid
// after a 30-day trial. Inert until NEXT_PUBLIC_UMAMI_WEBSITE_ID is set in
// the Vercel env, so this code ships now and goes live the moment the
// account exists. Swapping providers again is this block + lib/analytics.ts.
// Accept either the bare website UUID or a pasted <script> tag: Umami's UI
// hands you the whole snippet, and pasting that verbatim silently nests the
// tag inside data-website-id, so tracking looks configured but records
// nothing. Extract the first UUID and ignore the rest.
const UMAMI_WEBSITE_ID = (process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ?? "")
  .match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
const UMAMI_SRC =
  process.env.NEXT_PUBLIC_UMAMI_SRC ?? "https://cloud.umami.is/script.js";

// Both languages are built ahead of time, so the cached pages (the landing,
// the founding network) stay cached exactly as before the [locale] segment.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  // [locale] also catches any unknown one-segment address that skips the
  // proxy (a missing image, say): those are not languages, they are 404s.
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // Lets pages below render statically: without it every next-intl call
  // reads a request header and forces per-request rendering.
  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale} className="h-full">
      <head>
        {/* General Sans is SELF-HOSTED (globals.css @font-face, files in
            public/fonts) — the old Fontshare CDN link sent every visitor's
            IP to a third party and was undisclosed in the privacy policy.
            Upright weights only: the INFITRA wordmark's italic look comes
            from the browser synthesising oblique from the upright bold;
            real italic variants would lose the brand feel. */}
        <link
          rel="preload"
          href="/fonts/general-sans-700.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Inter is self-hosted too (globals.css). Only its latin file is
            preloaded, as next/font did; other scripts load when used. */}
        <link
          rel="preload"
          href="/fonts/inter-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      {/* no bg-surface here — the utility would override the #F2EFE8 canvas
          rule in globals.css with the grey surface token */}
      <body className="min-h-full flex flex-col antialiased text-on-surface">
        {/* Client components get only the shared texts here. Each area adds
            its own namespaces next to its pages, so no page ships the whole
            catalogue to the browser. */}
        <NextIntlClientProvider messages={{ error: messages.error }}>
          {children}
        </NextIntlClientProvider>
        {UMAMI_WEBSITE_ID && (
          <Script
            src={UMAMI_SRC}
            data-website-id={UMAMI_WEBSITE_ID}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
