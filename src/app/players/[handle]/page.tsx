import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { SiteHeader } from "@/components/SiteHeader";
import { MmrChart } from "@/components/MmrChart";
import { StatTiles } from "@/components/StatTiles";
import { CALIBRATION_MATCHES } from "@/domain/mmr";
import { gameDiff, PERIODS, winPct, type Period, type Totals } from "@/domain/stats";
import { getMatchViews } from "@/lib/confirmation";
import { ratingHistory } from "@/lib/mmr";
import { requireUser } from "@/lib/session";
import { findProfile, playerStats, type RankedPlayer } from "@/lib/stats";

export default async function PlayerPage({ params, searchParams }: PageProps<"/players/[handle]">) {
  const me = await requireUser();
  const [{ handle }, query] = await Promise.all([params, searchParams]);
  const found = await findProfile(decodeURIComponent(handle), me.player.id);
  if (found.kind === "missing") notFound();
  if (found.kind === "moved") redirect(`/players/${found.handle}`);
  const p = found.player;
  const rawPeriod = Array.isArray(query.period) ? query.period[0] : query.period;
  const period: Period = PERIODS.includes(rawPeriod as Period) ? (rawPeriod as Period) : "all";

  const [t, format, stats, history] = await Promise.all([
    getTranslations("stats"),
    getFormatter(),
    playerStats(p.id, period),
    ratingHistory(p.id),
  ]);
  const views = await getMatchViews(stats.mine.slice(0, 10).map((r) => r.matchId));
  const isMe = p.id === me.player.id;
  const linkable = (x: RankedPlayer) => x.deletedAt === null && (x.userId !== null || x.id === me.player.id);
  const name = (x: RankedPlayer) => (x.deletedAt ? "–" : x.displayName);

  const table = (rows: { player: RankedPlayer; totals: Totals }[], duo: boolean) => (
    <div className="board">
      <table>
        <thead>
          <tr>
            <th scope="col">{duo ? t("colDuo") : t("colPlayer")}</th>
            <th scope="col">{t("colMatches")}</th>
            <th scope="col">{t("colWins")}</th>
            <th scope="col">{t("colDiff")}</th>
            <th scope="col">{t("colPct")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player: x, totals }) => {
            const d = gameDiff(totals);
            const pct = winPct(totals);
            return (
              <tr key={x.id}>
                <td>
                  {duo && linkable(x) ? (
                    <Link className="who" href={`/duos/${p.handle}/${x.handle}`}>
                      {name(x)}
                    </Link>
                  ) : !duo && linkable(x) ? (
                    <Link className="who" href={`/players/${x.handle}`}>
                      {name(x)}
                    </Link>
                  ) : (
                    name(x)
                  )}
                </td>
                <td>{totals.matches}</td>
                <td>{totals.wins}</td>
                <td>{d > 0 ? `+${d}` : d}</td>
                <td>{pct === null ? "–" : Math.round(pct)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <main className="wrap">
      <SiteHeader />
      <header className="profilehead">
        <Avatar name={p.displayName} url={p.avatarUrl} size={64} />
        <div>
          <h1 className="name">{p.displayName}</h1>
          <p className="hint">
            @{p.handle}
            {p.userId === null ? ` · ${t("guestNote")}` : ""}
            {p.hideFromRankings ? ` · ${t("hidden")}` : ""}
          </p>
        </div>
      </header>
      <div className="card mmrcard">
        <div className="mmr">
          <b>{p.mmr}</b>
          <span className="hint">
            {t("mmr")}
            {p.ratedMatches < CALIBRATION_MATCHES ? ` · ${t("calibrating", { done: p.ratedMatches, total: CALIBRATION_MATCHES })}` : ""}
          </span>
        </div>
        <MmrChart points={history} label={t("mmrHistory")} />
        {p.ratedMatches < CALIBRATION_MATCHES ? <p className="hint">{t("mmrHint")}</p> : null}
      </div>
      <nav className="filters" aria-label="Period">
        {PERIODS.map((x) => (
          <Link key={x} href={`/players/${p.handle}?period=${x}`} aria-current={period === x ? "page" : undefined}>
            {t(`period.${x}`)}
          </Link>
        ))}
      </nav>

      {stats.totals.matches === 0 ? (
        <p className="hint">{t("noStats")}</p>
      ) : (
        <>
          <StatTiles totals={stats.totals} mine={stats.mine} />
          {stats.totals.lastPlayed ? (
            <p className="hint">{t("lastPlayed", { date: format.dateTime(new Date(`${stats.totals.lastPlayed}T12:00:00`), { dateStyle: "medium" }) })}</p>
          ) : null}
          {stats.best ? (
            <div className="card">
              <div className="section">{t("bestPartner")}</div>
              <p>
                <strong>{stats.best.player.displayName}</strong> · {stats.best.totals.wins}/{stats.best.totals.matches} ·{" "}
                {Math.round(winPct(stats.best.totals) ?? 0)}%
              </p>
            </div>
          ) : null}
          {stats.toughest.length > 0 ? (
            <>
              <div className="section">{t("toughest")}</div>
              {table(stats.toughest, false)}
            </>
          ) : null}
          <div className="section">{t("partners")}</div>
          {table(stats.partners, true)}
          <div className="section">{t("opponents")}</div>
          {table(stats.opponents, false)}
          <div className="section">{t("history")}</div>
          <div className="archive">
            {views.map((v) => (
              <MatchCard key={v.match.id} view={v} meId={p.id} />
            ))}
          </div>
        </>
      )}
      {isMe ? (
        <Link href="/settings" className="button">
          {t("settings")}
        </Link>
      ) : null}
      <BottomNav active={isMe ? "profile" : "rankings"} />
    </main>
  );
}
