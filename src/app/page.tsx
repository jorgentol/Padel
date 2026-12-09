import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <main className="wrap">
      <LanguageSwitcher />
      <header>
        <h1>
          {t("titleTop")}
          <br />
          {t("titleBottom")}
        </h1>
      </header>
      <p>{t("intro")}</p>
      <div className="section">{t("featuresTitle")}</div>
      <div className="card">
        <ul className="features">
          <li>{t("featureMatches")}</li>
          <li>{t("featureConfirm")}</li>
          <li>{t("featureStats")}</li>
          <li>{t("featureGroups")}</li>
        </ul>
      </div>
      <p className="hint">{t("comingSoon")}</p>
    </main>
  );
}
