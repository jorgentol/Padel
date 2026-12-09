import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { localeCookie, resolveLocale, type Locale } from "./locale";

const loaders: Record<Locale, () => Promise<{ default: Record<string, unknown> }>> = {
  nl: () => import("./nl.json"),
  en: () => import("./en.json"),
};

export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const locale = resolveLocale(
    cookieStore.get(localeCookie)?.value,
    headerStore.get("accept-language"),
  );
  return { locale, messages: (await loaders[locale]()).default };
});
