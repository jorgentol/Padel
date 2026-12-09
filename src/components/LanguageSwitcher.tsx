import { getLocale, getTranslations } from "next-intl/server";
import { setLocale } from "@/i18n/actions";
import { locales } from "@/i18n/locale";

export async function LanguageSwitcher() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("language")]);
  return (
    <form action={setLocale} className="lang" aria-label={t("label")}>
      {locales.map((value) => (
        <button key={value} type="submit" name="locale" value={value} aria-pressed={value === locale}>
          {t(value)}
        </button>
      ))}
    </form>
  );
}
