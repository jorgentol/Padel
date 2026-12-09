import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { canProposeEdit, canVoid, canVote } from "@/domain/confirmation";
import { canChangeMatchGroup } from "@/domain/groups";
import { getFreshMatchView, loadConfirmation } from "@/lib/confirmation";
import { groupById, myGroups } from "@/lib/groups";
import { getPickablePlayers, listRevisions } from "@/lib/matches";
import { matchRatingChanges } from "@/lib/mmr";
import { MatchGroupPicker } from "./MatchGroupPicker";
import { VotePanel } from "./VotePanel";
import { requireUser } from "@/lib/session";

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const me = await requireUser();
  const { id } = await params;
  const view = await getFreshMatchView(id);
  if (!view) notFound();

  const { match, revision, teams, sets, result } = view;
  const now = new Date();
  const [t, tc, tp, ts, format, revisions, confirmation, deltas, groups, group] = await Promise.all([
    getTranslations("match"),
    getTranslations("confirm"),
    getTranslations("player"),
    getTranslations("stats"),
    getFormatter(),
    listRevisions(id),
    loadConfirmation(view),
    match.status === "confirmed" ? matchRatingChanges(id) : Promise.resolve(new Map<string, number>()),
    myGroups(me.player),
    match.groupId ? groupById(match.groupId) : Promise.resolve(null),
  ]);
  const { state, tally, votes, voterIds } = confirmation;
  const voteBy = new Map(votes.map((v) => [v.playerId, v]));
  const myVote = voteBy.get(me.player.id)?.vote ?? null;
  const rules =
    match.status === "pending"
      ? tally.objections > 0
        ? tc("rulesObjected")
        : tc("rulesPending")
      : match.status === "disputed"
        ? tc("rulesDisputed")
        : match.status === "confirmed"
          ? tc("rulesConfirmed", { date: format.dateTime(match.confirmedAt ?? now, { dateStyle: "medium", timeStyle: "short" }) })
          : tc("rulesVoid");
  const name = (p: { displayName: string; deletedAt: Date | null }) => (p.deletedAt ? tp("deleted") : p.displayName);
  const proposerIds = [...new Set(revisions.map((r) => r.proposedByPlayerId))];
  const proposers = new Map(
    [...teams[0], ...teams[1], ...(await getPickablePlayers(me.player, proposerIds))].map((p) => [p.id, p]),
  );
  const deadlinePassed = revision.deadlineAt <= now;
  const inGroup = group ? groups.some((g) => g.id === group.id) : false;
  const canChangeGroup = canChangeMatchGroup(match.status, voterIds, me.player.id) === null && (groups.length > 0 || !!group);
  const groupChoices = group && !inGroup ? [...groups, group] : groups;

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
        <p className="hint">{rules}</p>
        <p className="hint">
          {t("group")}: {group ? inGroup ? <a href={`/groups/${group.slug}`}>{group.name}</a> : group.name : t("noGroupShort")}
        </p>
        {canChangeGroup ? <MatchGroupPicker matchId={match.id} groupId={match.groupId} groups={groupChoices} /> : null}
        {revision.note ? <p>“{revision.note}”</p> : null}
      </div>

      <div className="section">
        {tc("title")} · {tc("votes", { approvals: tally.approvals, majority: tally.majority })}
      </div>
      <ul className="card votes">
        {[...teams[0], ...teams[1]].map((p) => {
          const v = voteBy.get(p.id);
          const isVoter = voterIds.includes(p.id);
          const label = !isVoter
            ? tc("guestNoVote")
            : p.id === state.proposerId
              ? tc("proposer")
              : v
                ? v.vote === "approve"
                  ? tc("approved")
                  : tc("objected")
                : tc("waiting");
          const mark = !isVoter ? "·" : p.id === state.proposerId || v?.vote === "approve" ? "✓" : v ? "✗" : "…";
          return (
            <li key={p.id} className={`vote vote-${!isVoter ? "guest" : p.id === state.proposerId ? "approve" : (v?.vote ?? "waiting")}`}>
              <span className="mark" aria-hidden="true">
                {mark}
              </span>
              <span>
                <b>{name(p)}</b> <small>{label}</small>
                {deltas.has(p.id) ? (
                  <small className={`delta ${deltas.get(p.id)! >= 0 ? "up" : "down"}`} title={ts("mmrChange")}>
                    {" "}
                    {deltas.get(p.id)! >= 0 ? "+" : ""}
                    {deltas.get(p.id)} {ts("mmr")}
                  </small>
                ) : null}
                {v?.comment ? <small className="comment">“{v.comment}”</small> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <VotePanel
        matchId={match.id}
        canVote={canVote(state, me.player.id) === null}
        myVote={myVote}
        canEdit={canProposeEdit(match.status, voterIds, me.player.id) === null}
        canVoid={canVoid(match.status, { isCreator: match.createdByPlayerId === me.player.id, isAdmin: me.isAdmin }) === null}
      />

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
