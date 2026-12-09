import type { MatchView } from "@/lib/matches";

/** JSON shape of a match in the API. Deleted players have displayName null. */
export function serializeMatch(view: MatchView) {
  const { match, revision, teams, sets, result } = view;
  return {
    id: match.id,
    playedOn: match.playedOn,
    playedAt: match.playedAt,
    location: match.location,
    groupId: match.groupId,
    format: match.format,
    status: match.status,
    endedEarly: match.endedEarly,
    revision: { id: revision.id, no: revision.revisionNo, deadlineAt: revision.deadlineAt },
    teams: teams.map((team) => team.map((p) => ({ id: p.id, displayName: p.deletedAt ? null : p.displayName, handle: p.handle }))),
    sets,
    result: { winner: result.winner, setsWon: result.setsWon, gamesWon: result.gamesWon },
  };
}
