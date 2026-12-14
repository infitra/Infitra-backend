import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { loadMessages } from "@/messages";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: await loadMessages(locale),
    // German never falls back to English. A text that is missing is a bug to
    // be seen, not an English sentence on a German page: the build already
    // refuses a key that exists in one language only (scripts/check-i18n.mjs),
    // and if one slips through anyway the page fails instead of improvising.
    onError(error) {
      throw error;
    },
  };
});
