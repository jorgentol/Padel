import type messages from "./i18n/nl.json";
import type { Locale } from "./i18n/locale";

declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
