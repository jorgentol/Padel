import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { SiteHeader } from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/session";

export default async function HomePage() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("home")]);
  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>
          {t("titleTop")}
          <br />
          {t("titleBottom")}
        </h1>
      </header>

      {user ? (
        <>
          <p>{t("welcome", { name: user.player.displayName })}</p>
          <div className="section">{t("yourProfile")}</div>
          <Link href="/settings" className="card profile">
            <Avatar name={user.player.displayName} url={user.player.avatarUrl} />
            <span>
              <span className="name">{user.player.displayName}</span>
              <span className="tag">{t("handle", { handle: user.player.handle })}</span>
            </span>
          </Link>
          <p className="hint">{t("signedInIntro")}</p>
        </>
      ) : (
        <>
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
          <Link href="/login" className="button primary">
            {t("signIn")}
          </Link>
        </>
      )}
    </main>
  );
}
