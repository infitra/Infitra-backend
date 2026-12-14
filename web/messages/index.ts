import type { AppLocale } from "@/i18n/routing";
import en from "./en";

/**
 * Every text the interface shows, one folder per language, one file per area.
 *
 * English is the reference shape: `Messages` is its type, and each other
 * language is declared as `Messages`, so a missing key is a type error. The
 * build check (scripts/check-i18n.mjs) covers what types cannot see: extra
 * keys, placeholders that differ, an em-dash, an ß.
 */
export type Messages = typeof en;

export async function loadMessages(locale: AppLocale): Promise<Messages> {
  switch (locale) {
    case "en":
      return en;
    case "de":
      return (await import("./de")).default;
  }
}
