import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { LinkRequests } from "@/components/LinkRequests";
import { SiteHeader } from "@/components/SiteHeader";
import { incomingRequests } from "@/lib/guests";
import { getMatchViews, listFreshMatchesForPlayer, matchesToConfirm } from "@/lib/confirmation";
import { getCurrentUser } from "@/lib/session";

export default async function HomePage() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("home")]);
  const recent = user ? await listFreshMatchesForPlayer(user.player.id, { limit: 5 }) : [];
  const toConfirm = user ? await getMatchViews(await matchesToConfirm(user.player)) : [];
  const linkRequests = user ? await incomingRequests(user.player) : [];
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
          <LinkRequests requests={linkRequests} />
          {toConfirm.length > 0 ? (
            <>
              <div className="section">{t("toConfirm")}</div>
              <p className="hint">{t("toConfirmHint")}</p>
              <div className="archive">
                {toConfirm.map((v) => (
                  <MatchCard key={v.match.id} view={v} meId={user.player.id} highlight />
                ))}
              </div>
            </>
          ) : null}
          <div className="section">{t("recentMatches")}</div>
          <div className="archive">
            {recent.length === 0 ? <p className="hint">{t("noMatches")}</p> : null}
            {recent.map((v) => (
              <MatchCard key={v.match.id} view={v} meId={user.player.id} />
            ))}
          </div>
          {recent.length > 0 ? (
            <Link href="/matches" className="button">
              {t("allMatches")}
            </Link>
          ) : null}
          <p className="hint">{t("signedInIntro")}</p>
          <BottomNav active="home" />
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
