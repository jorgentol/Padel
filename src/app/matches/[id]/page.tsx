import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { getMatchView, getPickablePlayers, listRevisions } from "@/lib/matches";
import { requireUser } from "@/lib/session";

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const me = await requireUser();
  const { id } = await params;
  const view = await getMatchView(id);
  if (!view) notFound();

  const [t, tp, format, revisions] = await Promise.all([
    getTranslations("match"),
    getTranslations("player"),
    getFormatter(),
    listRevisions(id),
  ]);
  const { match, revision, teams, sets, result } = view;
  const name = (p: { displayName: string; deletedAt: Date | null }) => (p.deletedAt ? tp("deleted") : p.displayName);
  const proposerIds = [...new Set(revisions.map((r) => r.proposedByPlayerId))];
  const proposers = new Map(
    [...teams[0], ...teams[1], ...(await getPickablePlayers(me.player, proposerIds))].map((p) => [p.id, p]),
  );
  const now = new Date();
  const deadlinePassed = revision.deadlineAt <= now;

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("detailTitle")}</h1>
      </header>
      <p className="hint">
        {t("playedOn", { date: format.dateTime(new Date(`${match.playedOn}T12:00:00`), { dateStyle: "full" }) })}
        {match.playedAt ? ` · ${match.playedAt.slice(0, 5)}` : ""}
        {match.location ? ` · ${match.location}` : ""} · {t(`formats.${match.format}`)}
      </p>

      <div className="teams">
        {[0, 1].map((i) => (
          <div key={i} className={`team${result.winner === i + 1 ? " lead" : ""}`} style={{ order: i * 2 }}>
            <span className="tname">{teams[i].map(name).join(" & ")}</span>
            <span className="tscore" aria-label={t("sets")}>
              {result.setsWon[i]}
            </span>
            <span className="tag">{result.winner === i + 1 ? t("won") : result.valid && result.winner === null ? t("draw") : ""}</span>
          </div>
        ))}
        <span className="vs" style={{ order: 1 }}>
          –
        </span>
      </div>

      <div className="board">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("score")}</th>
              {sets.map((s, k) => (
                <th key={k} scope="col">
                  {s.superTiebreak ? "STB" : k + 1}
                </th>
              ))}
              <th scope="col">{t("games")}</th>
            </tr>
          </thead>
          <tbody>
            {[0, 1].map((i) => (
              <tr key={i} className={result.winner === i + 1 ? "top" : undefined}>
                <td className="who">{teams[i].map(name).join(" & ")}</td>
                {sets.map((s, k) => (
                  <td key={k} className="num">
                    {i === 0 ? s.team1 : s.team2}
                    {s.tiebreak ? <sup>{i === 0 ? s.tiebreak.team1 : s.tiebreak.team2}</sup> : null}
                  </td>
                ))}
                <td>{result.gamesWon[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <p>
          <span className={`status status-${match.status}`}>{t(`status.${match.status}`)}</span>
          {match.endedEarly ? <span className="badge">{t("timeBadge")}</span> : null}
        </p>
        {match.status === "pending" ? (
          <p className="hint">
            {deadlinePassed
              ? t("deadlinePassed")
              : t("deadline", { time: format.relativeTime(revision.deadlineAt, now).replace(/^(in|over) /, "") })}
          </p>
        ) : null}
      </div>

      <div className="section">{t("revisions")}</div>
      <ol className="card revisions">
        {revisions.map((r) => {
          const by = proposers.get(r.proposedByPlayerId);
          return (
            <li key={r.id}>
              {t("revision", {
                n: r.revisionNo,
                name: by ? name(by) : "?",
                date: format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" }),
              })}
            </li>
          );
        })}
      </ol>
      <BottomNav />
    </main>
  );
}
