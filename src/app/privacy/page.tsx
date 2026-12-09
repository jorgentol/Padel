import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacyPage");
  return { title: t("title") };
}

const SECTIONS = ["what", "shown", "cookies", "where", "delete"] as const;

/** Public privacy policy (needed for the Google login consent screen). */
export default async function PrivacyPage() {
  const t = await getTranslations("privacyPage");
  const contact = process.env.CONTACT_EMAIL?.trim();
  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>
      <p>{t("intro")}</p>
      {SECTIONS.map((s) => (
        <section key={s} className="stack">
          <div className="section">{t(`${s}.title`)}</div>
          <p>{t(`${s}.body`)}</p>
        </section>
      ))}
      <div className="section">{t("contact.title")}</div>
      <p>
        {contact ? (
          <>
            {t("contact.body")} <a href={`mailto:${contact}`}>{contact}</a>
          </>
        ) : (
          t("contact.noEmail")
        )}
      </p>
      <p className="hint">
        <Link href="/">{t("back")}</Link>
      </p>
    </main>
  );
}
