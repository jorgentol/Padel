import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { LinkRequests } from "@/components/LinkRequests";
import { SiteHeader } from "@/components/SiteHeader";
import { incomingRequests } from "@/lib/guests";
import { getMatchViews, listFreshMatchesForPlayer, matchesToConfirm } from "@/lib/confirmation";
import { myGroups } from "@/lib/groups";
import { getCurrentUser } from "@/lib/session";
import { playerStats, rankings } from "@/lib/stats";

export default async function HomePage() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("home")]);
  const recent = user ? await listFreshMatchesForPlayer(user.player.id, { limit: 5 }) : [];
  const toConfirm = user ? await getMatchViews(await matchesToConfirm(user.player)) : [];
  const linkRequests = user ? await incomingRequests(user.player) : [];
  const [ts, tg] = await Promise.all([getTranslations("stats"), getTranslations("groups")]);
  const stats = user ? await playerStats(user.player.id) : null;
  const mainGroup = user ? (await myGroups(user.player))[0] : undefined;
  const top = mainGroup ? (await rankings("games", "all", mainGroup.id)).players.slice(0, 5) : [];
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
          <Link href={`/players/${user.player.handle}`} className="card profile">
            <Avatar name={user.player.displayName} url={user.player.avatarUrl} />
            <span>
              <span className="name">{user.player.displayName}</span>
              <span className="tag">{t("handle", { handle: user.player.handle })}</span>
            </span>
          </Link>
          {stats ? (
            <div className="tiles">
              <div className="tile">
                <b>{user.player.mmr}</b>
                <span>{ts("mmr")}</span>
              </div>
              <div className="tile">
                <b>{stats.totals.matches}</b>
                <span>{ts("matches")}</span>
              </div>
              <div className="tile">
                <b>
                  {stats.totals.wins}-{stats.totals.losses}
                </b>
                <span>{ts("record")}</span>
              </div>
            </div>
          ) : null}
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
          {mainGroup ? (
            <>
              <div className="section">{mainGroup.name}</div>
              {top.length === 0 ? (
                <p className="hint">{tg("noMatches")}</p>
              ) : (
                <div className="board">
                  <table>
                    <tbody>
                      {top.map((row) => (
                        <tr key={row.item.id} className={`${row.position === 1 ? "top" : ""}${row.item.id === user.player.id ? " me" : ""}`}>
                          <td>
                            <span className="pos">{row.position}</span>
                            <span className="who">{row.item.displayName}</span>
                          </td>
                          <td className="num">{row.totals.gamesWon}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Link href={`/groups/${mainGroup.slug}`} className="button">
                {tg("open")}
              </Link>
            </>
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
