import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { match, matchRevision, matchSet, player } from "@/db/schema";
import { evaluateMatch } from "@/domain/scoring";
import {
  addResult,
  bestPartner,
  duoKey,
  emptyTotals,
  opponents,
  partners,
  resultsOf,
  toughestOpponents,
  duoTotals,
  periodStart,
  playerTotals,
  rank,
  type Period,
  type Ranked,
  type SortKey,
  type TeamResult,
  type Totals,
} from "@/domain/stats";
import { memberIds } from "@/lib/groups";
import { resultColumns, todayIn, type PlayerSummary } from "@/lib/matches";

interface TeamResultRow extends Record<string, unknown> {
  match_id: string;
  played_on: string;
  team: number;
  player_a: string;
  player_b: string;
  opponent_a: string;
  opponent_b: string;
  outcome: "win" | "loss" | "draw";
  sets_for: number;
  sets_against: number;
  games_for: number;
  games_against: number;
}

export interface ResultFilter {
  period?: Period;
  groupId?: string | null;
  /** Only matches that include this player. */
  playerId?: string;
}

/** Confirmed team results from the team_result view. */
export async function loadTeamResults(filter: ResultFilter = {}): Promise<TeamResult[]> {
  const from = periodStart(filter.period ?? "all", todayIn());
  const conditions = [sql`true`];
  if (from) conditions.push(sql`played_on >= ${from}`);
  if (filter.groupId) conditions.push(sql`group_id = ${filter.groupId}`);
  if (filter.playerId) {
    conditions.push(sql`match_id in (select match_id from team_result where player_a = ${filter.playerId} or player_b = ${filter.playerId})`);
  }
  const rows = await getDb().execute<TeamResultRow>(sql`
    select match_id, played_on::text as played_on, team, player_a, player_b, opponent_a, opponent_b,
           outcome, sets_for, sets_against, games_for, games_against
    from team_result
    where ${sql.join(conditions, sql` and `)}
    order by played_on desc, played_at desc nulls last, confirmed_at desc, team
  `);
  return rows.map((r) => ({
    matchId: r.match_id,
    playedOn: r.played_on,
    players: [r.player_a, r.player_b],
    opponents: [r.opponent_a, r.opponent_b],
    outcome: r.outcome,
    setsFor: r.sets_for,
    setsAgainst: r.sets_against,
    gamesFor: r.games_for,
    gamesAgainst: r.games_against,
  }));
}

const playerColumns = {
  id: player.id,
  displayName: player.displayName,
  handle: player.handle,
  avatarUrl: player.avatarUrl,
  userId: player.userId,
  deletedAt: player.deletedAt,
  hideFromRankings: player.hideFromRankings,
  mmr: player.mmr,
  ratedMatches: player.ratedMatches,
};

export type RankedPlayer = PlayerSummary & { hideFromRankings: boolean; mmr: number; ratedMatches: number };

export async function playersById(ids: string[]): Promise<Map<string, RankedPlayer>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb().select(playerColumns).from(player).where(inArray(player.id, ids));
  return new Map(rows.map((p) => [p.id, p]));
}

/** Who may appear in the global ranking: registered players and guests, not deleted, not hidden. */
const globallyListable = (p: RankedPlayer | undefined): p is RankedPlayer =>
  !!p && p.deletedAt === null && !p.hideFromRankings;

export interface Rankings {
  players: Ranked<RankedPlayer>[];
  duos: Ranked<[RankedPlayer, RankedPlayer]>[];
}

export async function rankings(sort: SortKey, period: Period, groupId?: string | null, minMatches = 5): Promise<Rankings> {
  const results = await loadTeamResults({ period, groupId });
  const ptotals = playerTotals(results);
  const dtotals = duoTotals(results);
  const people = await playersById([...ptotals.keys()]);
  // A group leaderboard shows its members, guests included; the global one
  // everyone (guests included) who did not hide themselves.
  const members = groupId ? await memberIds(groupId) : null;
  const listable = (p: RankedPlayer | undefined): p is RankedPlayer =>
    members ? !!p && p.deletedAt === null && members.has(p.id) : globallyListable(p);

  const playerRows: { item: RankedPlayer; totals: Totals; mmr: number }[] = [];
  for (const [id, totals] of ptotals) {
    const p = people.get(id);
    if (listable(p)) playerRows.push({ item: p, totals, mmr: p.mmr });
  }
  const duoRows: { item: [RankedPlayer, RankedPlayer]; totals: Totals; mmr: number }[] = [];
  for (const [key, totals] of dtotals) {
    const [a, b] = key.split("|").map((id) => people.get(id));
    if (listable(a) && listable(b)) duoRows.push({ item: [a, b], totals, mmr: Math.round((a.mmr + b.mmr) / 2) });
  }
  return { players: rank(playerRows, sort, minMatches), duos: rank(duoRows, sort, minMatches) };
}

export { duoKey };

/**
 * Fill in the stored result of revisions written before results were stored
 * (migration 0005). Idempotent; runs at startup.
 */
export async function backfillRevisionResults(): Promise<number> {
  const db = getDb();
  const todo = await db
    .select({ id: matchRevision.id, endedEarly: matchRevision.endedEarly, format: match.format })
    .from(matchRevision)
    .innerJoin(match, eq(match.id, matchRevision.matchId))
    .where(isNull(matchRevision.team1Sets));
  for (const rev of todo) {
    const sets = await db.select().from(matchSet).where(eq(matchSet.revisionId, rev.id)).orderBy(matchSet.setNo);
    const result = evaluateMatch(
      rev.format,
      sets.map((s) => ({
        team1: s.team1Games,
        team2: s.team2Games,
        tiebreak:
          s.tiebreakTeam1Points !== null && s.tiebreakTeam2Points !== null
            ? { team1: s.tiebreakTeam1Points, team2: s.tiebreakTeam2Points }
            : null,
        superTiebreak: s.isSuperTiebreak,
      })),
      { endedEarly: rev.endedEarly },
    );
    await db.update(matchRevision).set(resultColumns(result)).where(and(eq(matchRevision.id, rev.id), isNull(matchRevision.team1Sets)));
  }
  return todo.length;
}



// ---------------------------------------------------------------------------
// Player and duo pages
// ---------------------------------------------------------------------------

export type ProfilePlayer = RankedPlayer & { createdByPlayerId: string | null; mergedIntoPlayerId: string | null };

export type ProfileLookup =
  | { kind: "ok"; player: ProfilePlayer }
  | { kind: "moved"; handle: string }
  | { kind: "missing" };

/**
 * Find a player by handle for a profile page. Deleted players and other
 * people's guests are not shown; a linked guest points to its account.
 */
export async function findProfile(handle: string, viewerPlayerId: string): Promise<ProfileLookup> {
  const db = getDb();
  const [p] = await db
    .select({ ...playerColumns, createdByPlayerId: player.createdByPlayerId, mergedIntoPlayerId: player.mergedIntoPlayerId })
    .from(player)
    .where(sql`lower(${player.handle}) = lower(${handle})`)
    .limit(1);
  if (!p || p.deletedAt) return { kind: "missing" };
  if (p.mergedIntoPlayerId) {
    const [target] = await db.select({ handle: player.handle, deletedAt: player.deletedAt }).from(player).where(eq(player.id, p.mergedIntoPlayerId));
    return target && !target.deletedAt ? { kind: "moved", handle: target.handle } : { kind: "missing" };
  }
  if (p.userId === null && p.createdByPlayerId !== viewerPlayerId) return { kind: "missing" };
  return { kind: "ok", player: p };
}

export interface PlayerStats {
  totals: Totals;
  mine: TeamResult[];
  partners: { player: RankedPlayer; totals: Totals }[];
  opponents: { player: RankedPlayer; totals: Totals }[];
  best: { player: RankedPlayer; totals: Totals } | null;
  toughest: { player: RankedPlayer; totals: Totals }[];
}

export async function playerStats(playerId: string, period: Period = "all"): Promise<PlayerStats> {
  const results = await loadTeamResults({ period, playerId });
  const mine = resultsOf(results, playerId);
  const prows = partners(results, playerId);
  const orows = opponents(results, playerId);
  const people = await playersById([...new Set([...prows.map((r) => r.partnerId), ...orows.map((r) => r.opponentId)])]);
  const withPlayer = <R extends { totals: Totals }>(rows: R[], id: (r: R) => string) =>
    rows.flatMap((r) => {
      const p = people.get(id(r));
      return p ? [{ player: p, totals: r.totals }] : [];
    });
  const best = bestPartner(prows);
  return {
    totals: mine.reduce(addResult, emptyTotals()),
    mine,
    partners: withPlayer(prows, (r) => r.partnerId),
    opponents: withPlayer(orows, (r) => r.opponentId),
    best: best ? (withPlayer([best], (r) => r.partnerId)[0] ?? null) : null,
    toughest: withPlayer(toughestOpponents(orows), (r) => r.opponentId),
  };
}

export interface DuoStats {
  totals: Totals;
  mine: TeamResult[];
}

/** Matches the two players played together, newest first. */
export async function duoStats(a: string, b: string, period: Period = "all"): Promise<DuoStats> {
  const results = await loadTeamResults({ period, playerId: a });
  const key = duoKey(a, b);
  const mine = results.filter((r) => duoKey(r.players[0], r.players[1]) === key);
  return { totals: mine.reduce(addResult, emptyTotals()), mine };
}
