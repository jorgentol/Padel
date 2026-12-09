import "server-only";
import { and, desc, eq, ilike, inArray, isNull, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  match,
  matchPlayer,
  matchRevision,
  matchSet,
  player,
  type Match,
  type MatchRevision,
  type Player,
  type RevisionTeams,
} from "@/db/schema";
import { deadlineFrom } from "@/domain/confirmation";
import { handleCandidates } from "@/domain/handle";
import { admitToGroup, memberIds } from "@/lib/groups";
import { evaluateMatch, MATCH_FORMATS, type MatchResult, type SetScore } from "@/domain/scoring";

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const score = z.number().int().min(0).max(99);

export const setInputSchema = z.object({
  team1: score,
  team2: score,
  tiebreak: z.object({ team1: score, team2: score }).nullish(),
  superTiebreak: z.boolean().optional(),
});

export const newMatchSchema = z.object({
  playedOn: z.iso.date(),
  playedAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullish(),
  location: z.string().trim().max(80).nullish(),
  groupId: z.uuid().nullish(),
  format: z.enum(MATCH_FORMATS),
  endedEarly: z.boolean().default(false),
  teams: z.tuple([z.tuple([z.uuid(), z.uuid()]), z.tuple([z.uuid(), z.uuid()])]),
  sets: z.array(setInputSchema).min(1).max(5),
});

export type NewMatchInput = z.infer<typeof newMatchSchema>;

export type CreateMatchError =
  | { code: "invalid_input" }
  | { code: "duplicate_player" }
  | { code: "not_a_participant" }
  | { code: "unknown_player" }
  | { code: "future_date" }
  | { code: "not_in_group" }
  | { code: "invalid_score"; result: MatchResult };

export function autoApproveHours(): number {
  const n = Number(process.env.AUTO_APPROVE_HOURS);
  return Number.isFinite(n) && n > 0 ? n : 24;
}

// ---------------------------------------------------------------------------
// Players and guests
// ---------------------------------------------------------------------------

export type PlayerSummary = Pick<Player, "id" | "displayName" | "handle" | "avatarUrl" | "userId" | "deletedAt">;

const playerColumns = {
  id: player.id,
  displayName: player.displayName,
  handle: player.handle,
  avatarUrl: player.avatarUrl,
  userId: player.userId,
  deletedAt: player.deletedAt,
};

/** Players someone can pick for a match: registered players, plus guests they created. */
export async function searchPlayers(me: Player, query: string, limit = 10): Promise<PlayerSummary[]> {
  const q = query.trim();
  if (q.length === 0) return recentPlayers(me, limit);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return getDb()
    .select(playerColumns)
    .from(player)
    .where(
      and(
        isNull(player.deletedAt),
        isNull(player.mergedIntoPlayerId),
        or(isNotNull(player.userId), eq(player.createdByPlayerId, me.id)),
        or(ilike(player.displayName, like), ilike(player.handle, like)),
      ),
    )
    .orderBy(player.displayName)
    .limit(limit);
}

/** The people I played with most recently, most recent first (excluding me). */
export async function recentPlayers(me: Player, limit = 10): Promise<PlayerSummary[]> {
  const rows = await getDb().execute<{ player_id: string; last_played: string }>(sql`
    select mp.player_id, max(m.played_on) as last_played
    from ${matchPlayer} mine
    join ${match} m on m.id = mine.match_id and m.status <> 'void'
    join ${matchPlayer} mp on mp.match_id = m.id and mp.player_id <> ${me.id}
    where mine.player_id = ${me.id}
    group by mp.player_id
    order by last_played desc
    limit ${limit}
  `);
  const ids = rows.map((r) => r.player_id);
  if (ids.length === 0) return [];
  const players = await getDb().select(playerColumns).from(player).where(inArray(player.id, ids));
  const byId = new Map(players.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is PlayerSummary => !!p && !p.deletedAt);
}

/** Look up pickable players by id (registered, or guests created by me). */
export async function getPickablePlayers(me: Player, ids: string[]): Promise<PlayerSummary[]> {
  const valid = ids.filter((id) => z.uuid().safeParse(id).success);
  if (valid.length === 0) return [];
  return getDb()
    .select(playerColumns)
    .from(player)
    .where(
      and(
        inArray(player.id, valid),
        isNull(player.deletedAt),
        isNull(player.mergedIntoPlayerId),
        or(isNotNull(player.userId), eq(player.createdByPlayerId, me.id)),
      ),
    );
}

export const guestNameSchema = z.string().trim().min(1).max(40);

/** Create a guest player (no account) owned by `me`. */
export async function createGuest(me: Player, displayName: string): Promise<PlayerSummary> {
  const db = getDb();
  for (const handle of handleCandidates(displayName, "guest")) {
    const [created] = await db
      .insert(player)
      .values({ displayName, handle, createdByPlayerId: me.id })
      .onConflictDoNothing()
      .returning(playerColumns);
    if (created) return created;
  }
  /* c8 ignore next */
  throw new Error("unreachable");
}

// ---------------------------------------------------------------------------
// Creating a match
// ---------------------------------------------------------------------------

export function todayIn(timeZone = process.env.TZ || "Europe/Amsterdam"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export const resultInputSchema = newMatchSchema.pick({ format: true, endedEarly: true, teams: true, sets: true });
export type ResultInput = z.infer<typeof resultInputSchema>;

export interface CheckedResult {
  teams: RevisionTeams;
  sets: SetScore[];
  result: MatchResult;
}

/** Columns that store a revision's computed result (see match_revision in the schema). */
export function resultColumns(result: MatchResult) {
  return {
    winner: result.winner,
    team1Sets: result.setsWon[0],
    team2Sets: result.setsWon[1],
    team1Games: result.gamesWon[0],
    team2Games: result.gamesWon[1],
  };
}

/**
 * Validate players and score of a result (new match or edit): four distinct,
 * usable players including `me`, and a valid score for the format.
 */
export async function checkResult(
  me: Player,
  input: ResultInput,
  /** Players already in the match being edited; their guests may stay in it. */
  alreadyInMatch: readonly string[] = [],
): Promise<{ ok: true; value: CheckedResult } | { ok: false; error: CreateMatchError }> {
  const ids = [...input.teams[0], ...input.teams[1]];
  if (new Set(ids).size !== 4) return { ok: false, error: { code: "duplicate_player" } };
  if (!ids.includes(me.id)) return { ok: false, error: { code: "not_a_participant" } };

  const sets: SetScore[] = input.sets.map((s) => ({
    team1: s.team1,
    team2: s.team2,
    tiebreak: s.tiebreak ?? null,
    superTiebreak: s.superTiebreak ?? false,
  }));
  const result = evaluateMatch(input.format, sets, { endedEarly: input.endedEarly });
  if (!result.valid) return { ok: false, error: { code: "invalid_score", result } };

  const found = await getDb()
    .select({
      id: player.id,
      userId: player.userId,
      createdBy: player.createdByPlayerId,
      deletedAt: player.deletedAt,
      mergedInto: player.mergedIntoPlayerId,
    })
    .from(player)
    .where(inArray(player.id, ids));
  // Registered players, guests created by me, or anyone already in the match being edited.
  // Deleted players can't be added (but may stay when already in the match).
  const usable = found.filter(
    (p) =>
      alreadyInMatch.includes(p.id) ||
      (!p.deletedAt && !p.mergedInto && (p.userId !== null || p.createdBy === me.id)),
  );
  if (usable.length !== 4) return { ok: false, error: { code: "unknown_player" } };

  return { ok: true, value: { teams: { team1: input.teams[0], team2: input.teams[1] }, sets, result } };
}

export function setRows(revisionId: string, sets: SetScore[]) {
  return sets.map((s, i) => ({
    revisionId,
    setNo: i + 1,
    team1Games: s.team1,
    team2Games: s.team2,
    tiebreakTeam1Points: s.tiebreak?.team1 ?? null,
    tiebreakTeam2Points: s.tiebreak?.team2 ?? null,
    isSuperTiebreak: s.superTiebreak ?? false,
  }));
}

export function playerRows(matchId: string, teams: RevisionTeams) {
  return [teams.team1, teams.team2].flatMap((team, t) =>
    team.map((playerId, slot) => ({ matchId, playerId, team: t + 1, slot: slot + 1 })),
  );
}

export async function createMatch(
  me: Player,
  raw: unknown,
): Promise<{ ok: true; id: string } | { ok: false; error: CreateMatchError }> {
  const parsed = newMatchSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "invalid_input" } };
  const input = parsed.data;
  // Allow one day of slack for time zones.
  if (input.playedOn > addDays(todayIn(), 1)) return { ok: false, error: { code: "future_date" } };

  const groupId = input.groupId ?? null;
  // Guests who are members of the group may be picked by any member.
  const checked = await checkResult(me, input, groupId ? [...(await memberIds(groupId))] : []);
  if (!checked.ok) return checked;
  const { teams, sets, result } = checked.value;
  const deadline = deadlineFrom(new Date(), autoApproveHours());

  const id = await getDb().transaction(async (tx) => {
    if (groupId && (await admitToGroup(tx, groupId, me, [...teams.team1, ...teams.team2]))) return null;
    const [m] = await tx
      .insert(match)
      .values({
        playedOn: input.playedOn,
        playedAt: input.playedAt ?? null,
        location: input.location || null,
        groupId,
        format: input.format,
        endedEarly: input.endedEarly,
        createdByPlayerId: me.id,
      })
      .returning({ id: match.id });
    const [rev] = await tx
      .insert(matchRevision)
      .values({
        matchId: m.id,
        revisionNo: 1,
        proposedByPlayerId: me.id,
        deadlineAt: deadline,
        endedEarly: input.endedEarly,
        players: teams,
        ...resultColumns(result),
      })
      .returning({ id: matchRevision.id });
    await tx.insert(matchSet).values(setRows(rev.id, sets));
    await tx.insert(matchPlayer).values(playerRows(m.id, teams));
    await tx.update(match).set({ currentRevisionId: rev.id }).where(eq(match.id, m.id));
    return m.id;
  });
  if (!id) return { ok: false, error: { code: "not_in_group" } };
  return { ok: true, id };
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Reading matches
// ---------------------------------------------------------------------------

export interface MatchView {
  match: Match;
  revision: MatchRevision;
  teams: [PlayerSummary[], PlayerSummary[]];
  sets: SetScore[];
  result: MatchResult;
}

async function loadViews(matches: Match[]): Promise<MatchView[]> {
  const db = getDb();
  const revisionIds = matches.map((m) => m.currentRevisionId).filter((id): id is string => !!id);
  if (revisionIds.length === 0) return [];
  const [revisions, sets] = await Promise.all([
    db.select().from(matchRevision).where(inArray(matchRevision.id, revisionIds)),
    db.select().from(matchSet).where(inArray(matchSet.revisionId, revisionIds)).orderBy(matchSet.revisionId, matchSet.setNo),
  ]);
  const playerIds = [...new Set(revisions.flatMap((r) => [...r.players.team1, ...r.players.team2]))];
  const players = playerIds.length
    ? await db.select(playerColumns).from(player).where(inArray(player.id, playerIds))
    : [];
  const playerById = new Map(players.map((p) => [p.id, p]));
  const revisionById = new Map(revisions.map((r) => [r.id, r]));

  return matches.flatMap((m) => {
    const revision = m.currentRevisionId ? revisionById.get(m.currentRevisionId) : undefined;
    if (!revision) return [];
    const setScores: SetScore[] = sets
      .filter((s) => s.revisionId === revision.id)
      .map((s) => ({
        team1: s.team1Games,
        team2: s.team2Games,
        tiebreak:
          s.tiebreakTeam1Points !== null && s.tiebreakTeam2Points !== null
            ? { team1: s.tiebreakTeam1Points, team2: s.tiebreakTeam2Points }
            : null,
        superTiebreak: s.isSuperTiebreak,
      }));
    const team = (ids: [string, string]) => ids.map((id) => playerById.get(id)).filter((p): p is PlayerSummary => !!p);
    return [
      {
        match: m,
        revision,
        teams: [team(revision.players.team1), team(revision.players.team2)],
        sets: setScores,
        result: evaluateMatch(m.format, setScores, { endedEarly: revision.endedEarly }),
      },
    ];
  });
}

export const MATCH_STATUSES = ["pending", "confirmed", "disputed", "void"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export async function listMatchesForPlayer(
  playerId: string,
  options: { status?: MatchStatus; limit?: number } = {},
): Promise<MatchView[]> {
  const mine = getDb().select({ id: matchPlayer.matchId }).from(matchPlayer).where(eq(matchPlayer.playerId, playerId));
  const rows = await getDb()
    .select()
    .from(match)
    .where(and(inArray(match.id, mine), options.status ? eq(match.status, options.status) : undefined))
    .orderBy(desc(match.playedOn), desc(match.createdAt))
    .limit(options.limit ?? 50);
  return loadViews(rows);
}

export async function getMatchView(id: string): Promise<MatchView | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const rows = await getDb().select().from(match).where(eq(match.id, id)).limit(1);
  const [view] = await loadViews(rows);
  return view ?? null;
}

export async function listRevisions(matchId: string): Promise<MatchRevision[]> {
  return getDb().select().from(matchRevision).where(eq(matchRevision.matchId, matchId)).orderBy(matchRevision.revisionNo);
}
