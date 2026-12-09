import Link from "next/link";
import { Fragment } from "react";
import { getTranslations } from "next-intl/server";
import { gameDiff, PERIODS, SORT_KEYS, winPct, type Period, type SortKey } from "@/domain/stats";
import type { Rankings } from "@/lib/stats";

export type BoardType = "players" | "duos";

export function parseBoardParams(params: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const sort: SortKey = SORT_KEYS.includes(one(params.sort) as SortKey) ? (one(params.sort) as SortKey) : "games";
  const period: Period = PERIODS.includes(one(params.period) as Period) ? (one(params.period) as Period) : "all";
  const type: BoardType = one(params.type) === "duos" ? "duos" : "players";
  return { sort, period, type };
}

/** Filters and leaderboard table, shared by the global rankings and group pages. */
export async function RankingBoard({
  data,
  basePath,
  sort,
  period,
  type,
  meId,
  minMatches,
}: {
  data: Rankings;
  basePath: string;
  sort: SortKey;
  period: Period;
  type: BoardType;
  meId: string;
  minMatches: number;
}) {
  const t = await getTranslations("stats");
  const href = (p: Partial<{ sort: string; period: string; type: string }>) =>
    `${basePath}?${new URLSearchParams({ type, sort, period, ...p })}`;
  const rows = type === "players" ? data.players : data.duos;
  const profileLink = (p: { handle: string; userId: string | null; id: string }) => p.userId !== null || p.id === meId;

  return (
    <>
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
      <nav className="filters" aria-label={t("periodLabel")}>
        {PERIODS.map((p) => (
          <Link key={p} href={href({ period: p })} aria-current={period === p ? "page" : undefined}>
            {t(`period.${p}`)}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="hint">{sort === "winpct" ? t("winpctMin", { min: minMatches }) : t("empty")}</p>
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
                const people = Array.isArray(row.item) ? row.item : [row.item];
                const isMe = people.some((p) => p.id === meId);
                const link = Array.isArray(row.item)
                  ? people.every(profileLink)
                    ? `/duos/${row.item[0].handle}/${row.item[1].handle}`
                    : null
                  : profileLink(row.item)
                    ? `/players/${row.item.handle}`
                    : null;
                const label = people.map((p, i) => (
                  <Fragment key={p.id}>
                    {i > 0 ? " & " : null}
                    {p.displayName}
                    {p.userId === null ? <small className="guesttag">{t("guestTag")}</small> : null}
                  </Fragment>
                ));
                const d = gameDiff(row.totals);
                return (
                  <tr key={people.map((p) => p.id).join("|")} className={`${row.position === 1 ? "top" : ""}${isMe ? " me" : ""}`}>
                    <td>
                      <div className="rk">
                        <span className="pos">{row.position}</span>
                        {link ? (
                          <Link href={link} className="who">
                            {label}
                          </Link>
                        ) : (
                          <span className="who">{label}</span>
                        )}
                      </div>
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
                      {row.totals.matches >= minMatches ? Math.round(winPct(row.totals) ?? 0) : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">{t("winpctMin", { min: minMatches })}</p>
    </>
  );
}
