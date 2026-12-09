import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { gameDiff, PERIODS, SORT_KEYS, winPct, type Period, type SortKey } from "@/domain/stats";
import { requireUser } from "@/lib/session";
import { rankings } from "@/lib/stats";

const MIN_MATCHES = 5;

export default async function RankingsPage({ searchParams }: PageProps<"/rankings">) {
  const me = await requireUser();
  const [t, params] = await Promise.all([getTranslations("stats"), searchParams]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const sort: SortKey = SORT_KEYS.includes(one(params.sort) as SortKey) ? (one(params.sort) as SortKey) : "games";
  const period: Period = PERIODS.includes(one(params.period) as Period) ? (one(params.period) as Period) : "all";
  const type = one(params.type) === "duos" ? "duos" : "players";
  const data = await rankings(sort, period, null, MIN_MATCHES);
  const href = (p: Partial<{ sort: string; period: string; type: string }>) =>
    `/rankings?${new URLSearchParams({ type, sort, period, ...p })}`;
  const rows = type === "players" ? data.players : data.duos;

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("rankingsTitle")}</h1>
      </header>
      <nav className="filters" aria-label={t("rankingsTitle")}>
        <Link href={href({ type: "players" })} aria-current={type === "players" ? "page" : undefined}>
          {t("players")}
        </Link>
        <Link href={href({ type: "duos" })} aria-current={type === "duos" ? "page" : undefined}>
          {t("duos")}
        </Link>
      </nav>
      <nav className="filters" aria-label={t("sortBy")}>
        {SORT_KEYS.map((k) => (
          <Link key={k} href={href({ sort: k })} aria-current={sort === k ? "page" : undefined}>
            {t(`sort.${k}`)}
          </Link>
        ))}
      </nav>
      <nav className="filters" aria-label="Period">
        {PERIODS.map((p) => (
          <Link key={p} href={href({ period: p })} aria-current={period === p ? "page" : undefined}>
            {t(`period.${p}`)}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="hint">{sort === "winpct" ? t("winpctMin", { min: MIN_MATCHES }) : t("empty")}</p>
      ) : (
        <div className="board">
          <table>
            <caption>{t(`sort.${sort}`)}</caption>
            <thead>
              <tr>
                <th scope="col">{type === "players" ? t("colPlayer") : t("colDuo")}</th>
                <th scope="col">{t("colMatches")}</th>
                <th scope="col">{t("colWins")}</th>
                <th scope="col">{sort === "mmr" ? t("colMmr") : t("colGames")}</th>
                <th scope="col">{t("colDiff")}</th>
                <th scope="col">{t("colPct")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isMe = Array.isArray(row.item) ? row.item.some((p) => p.id === me.player.id) : row.item.id === me.player.id;
                const link = Array.isArray(row.item)
                  ? `/duos/${row.item[0].handle}/${row.item[1].handle}`
                  : `/players/${row.item.handle}`;
                const label = Array.isArray(row.item) ? row.item.map((p) => p.displayName).join(" & ") : row.item.displayName;
                const d = gameDiff(row.totals);
                return (
                  <tr key={link} className={`${row.position === 1 ? "top" : ""}${isMe ? " me" : ""}`}>
                    <td>
                      <span className="pos">{row.position}</span>
                      <Link href={link} className="who">
                        {label}
                      </Link>
                    </td>
                    <td>{row.totals.matches}</td>
                    <td>{row.totals.wins}</td>
                    {sort === "mmr" ? (
                      <td className="num">{row.mmr}</td>
                    ) : (
                      <td className={sort === "games" ? "num" : undefined}>{row.totals.gamesWon}</td>
                    )}
                    <td className={sort === "diff" ? "num" : undefined}>{d > 0 ? `+${d}` : d}</td>
                    <td className={sort === "winpct" ? "num" : undefined}>
                      {row.totals.matches >= MIN_MATCHES ? Math.round(winPct(row.totals) ?? 0) : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">{t("winpctMin", { min: MIN_MATCHES })}</p>
      <BottomNav active="rankings" />
    </main>
  );
}
