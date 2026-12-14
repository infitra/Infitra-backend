import { defineRouting } from "next-intl/routing";

/**
 * Language lives in the address, and nowhere else.
 *
 * English keeps the addresses it always had (/apply); German is the same path
 * under /de (/de/apply). Nothing is ever guessed from the browser: outreach
 * links to German pages, and a link someone shares must open in the language
 * it was shared in. So no detection, no language cookie, and no automatic
 * `Link` header advertising the other language (hreflang is added by hand
 * when a phase is released, see i18n/german.ts).
 *
 * A Germany/Austria variant later is one more entry here plus a small
 * override folder in messages/: no component changes.
 */
export const routing = defineRouting({
  locales: ["en", "de"],
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
});

export type AppLocale = (typeof routing.locales)[number];
