import type { AppLocale } from "@/i18n/routing";
import type { Messages } from "@/messages";

// Makes every `t("…")` key and every locale value type-checked.
declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: Messages;
  }
}
