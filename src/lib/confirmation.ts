import "server-only";
import { canChangeMatchGroup } from "@/domain/groups";
import { admitToGroup, memberIds } from "@/lib/groups";
import { recomputeRatingsSafely } from "@/lib/mmr";
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { match, matchPlayer, matchRevision, matchSet, matchVote, player, type Player } from "@/db/schema";
import {
  canProposeEdit,
  canVoid,
  canVote,
  deadlineFrom,
  resolveStatus,
  tally,
  type MatchStatus,
  type RevisionState,
  type Tally,
  type Vote,
} from "@/domain/confirmation";
import {
  autoApproveHours,
  checkResult,
  getMatchView,
  listMatchesForPlayer,
  playerRows,
  resultColumns,
  resultInputSchema,
  setRows,
  type CreateMatchError,
  type MatchView,
} from "@/lib/matches";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// ---------------------------------------------------------------------------
// Loading state
// ---------------------------------------------------------------------------

export interface VoteRow {
  playerId: string;
  vote: Vote;
  comment: string | null;
  createdAt: Date;
}

export interface Confirmation {
  state: RevisionState;
  tally: Tally;
  votes: VoteRow[];
  /** Registered participants, who may vote and propose edits. */
  voterIds: string[];
}

async function voterIdsFor(db: Db | Tx, playerIds: string[]): Promise<string[]> {
  const rows = await db
    .select({ id: player.id })
    .from(player)
    .where(and(inArray(player.id, playerIds), sql`${player.userId} is not null`, isNull(player.deletedAt)));
  const ok = new Set(rows.map((r) => r.id));
  return playerIds.filter((id) => ok.has(id));
}

export async function loadConfirmation(view: MatchView, db: Db | Tx = getDb()): Promise<Confirmation> {
  const ids = [...view.revision.players.team1, ...view.revision.players.team2];
  const [voterIds, votes] = await Promise.all([
    voterIdsFor(db, ids),
    db
      .select({ playerId: matchVote.playerId, vote: matchVote.vote, comment: matchVote.comment, createdAt: matchVote.createdAt })
      .from(matchVote)
      .where(eq(matchVote.revisionId, view.revision.id)),
  ]);
  const state: RevisionState = {
    status: view.match.status,
    voterIds,
    proposerId: view.revision.proposedByPlayerId,
    votes: new Map(votes.map((v) => [v.playerId, v.vote])),
    deadlineAt: view.revision.deadlineAt,
  };
  return { state, tally: tally(state), votes, voterIds };
}

// ---------------------------------------------------------------------------
// Status updates
// ---------------------------------------------------------------------------

/**
 * Re-evaluate one match's status from its current revision, votes and deadline,
 * and store it when it changed. Locks the match row; safe to call from anywhere.
 */
export async function refreshStatus(matchId: string, now = new Date()): Promise<MatchStatus | null> {
  let ratingsChanged = false;
  const next = await getDb().transaction(async (tx) => {
    const [m] = await tx.select().from(match).where(eq(match.id, matchId)).for("update");
    if (!m || !m.currentRevisionId) return null;
    const [rev] = await tx.select().from(matchRevision).where(eq(matchRevision.id, m.currentRevisionId));
    const votes = await tx.select().from(matchVote).where(eq(matchVote.revisionId, rev.id));
    const voterIds = await voterIdsFor(tx, [...rev.players.team1, ...rev.players.team2]);
    const next = resolveStatus(
      {
        status: m.status,
        voterIds,
        proposerId: rev.proposedByPlayerId,
        votes: new Map(votes.map((v) => [v.playerId, v.vote])),
        deadlineAt: rev.deadlineAt,
      },
      now,
    );
    if (next !== m.status) {
      await tx
        .update(match)
        .set({ status: next, confirmedAt: next === "confirmed" ? now : null })
        .where(eq(match.id, m.id));
      ratingsChanged = next === "confirmed" || m.status === "confirmed";
    }
    return next;
  });
  if (ratingsChanged) await recomputeRatingsSafely();
  return next;
}

/** Lazy check on read: apply passed deadlines to the given views (mutates them). */
export async function refreshDueViews(views: MatchView[], now = new Date()): Promise<void> {
  for (const view of views) {
    if (view.match.status === "pending" && view.revision.deadlineAt <= now) {
      const status = await refreshStatus(view.match.id, now);
      if (status && status !== view.match.status) {
        view.match = { ...view.match, status, confirmedAt: status === "confirmed" ? now : null };
      }
    }
  }
}

/**
 * Auto-approve sweep: every pending match whose current revision's deadline
 * passed. Idempotent; guarded by an advisory lock so only one replica runs it.
 */
export async function sweep(now = new Date()): Promise<number> {
  const db = getDb();
  const [{ locked }] = await db.execute<{ locked: boolean }>(sql`select pg_try_advisory_lock(727001) as locked`);
  if (!locked) return 0;
  try {
    const due = await db
      .select({ id: match.id })
      .from(match)
      .innerJoin(matchRevision, eq(matchRevision.id, match.currentRevisionId))
      .where(and(eq(match.status, "pending"), lte(matchRevision.deadlineAt, now)));
    let changed = 0;
    for (const { id } of due) {
      const status = await refreshStatus(id, now);
      if (status !== "pending") changed++;
    }
    return changed;
  } finally {
    await db.execute(sql`select pg_advisory_unlock(727001)`);
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type ConfirmationError =
  | { code: "not_found" }
  | { code: "invalid_input" }
  | { code: "not_a_voter" | "is_proposer" | "match_closed" }
  | { code: "not_a_participant" | "match_void" }
  | { code: "not_allowed" | "already_void" | "confirmed" }
  | CreateMatchError;

type Result = { ok: true; status: MatchStatus } | { ok: false; error: ConfirmationError };

export const voteSchema = z.object({
  vote: z.enum(["approve", "object"]),
  comment: z.string().trim().max(280).nullish(),
});

export async function castVote(me: Player, view: MatchView, raw: unknown): Promise<Result> {
  const parsed = voteSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "invalid_input" } };
  const { state } = await loadConfirmation(view);
  const denied = canVote(state, me.id);
  if (denied) return { ok: false, error: { code: denied } };

  await getDb()
    .insert(matchVote)
    .values({ revisionId: view.revision.id, playerId: me.id, vote: parsed.data.vote, comment: parsed.data.comment || null })
    .onConflictDoUpdate({
      target: [matchVote.revisionId, matchVote.playerId],
      set: { vote: parsed.data.vote, comment: parsed.data.comment || null, createdAt: new Date() },
    });
  const status = (await refreshStatus(view.match.id)) ?? view.match.status;
  return { ok: true, status };
}

export const revisionSchema = resultInputSchema.extend({
  note: z.string().trim().max(280).nullish(),
});

/**
 * Propose an edit: a new revision with new players and/or score. It
 * supersedes the old one, resets the votes and starts a new deadline. A
 * confirmed match leaves the stats until it is confirmed again.
 */
export async function proposeRevision(me: Player, view: MatchView, raw: unknown): Promise<Result> {
  const parsed = revisionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "invalid_input" } };
  const { voterIds } = await loadConfirmation(view);
  const denied = canProposeEdit(view.match.status, voterIds, me.id);
  if (denied) return { ok: false, error: { code: denied } };

  const current = [...view.revision.players.team1, ...view.revision.players.team2];
  const groupId = view.match.groupId;
  const checked = await checkResult(me, parsed.data, groupId ? [...current, ...(await memberIds(groupId))] : current);
  if (!checked.ok) return checked;
  const { teams, sets, result } = checked.value;
  const now = new Date();

  const admitted = await getDb().transaction(async (tx) => {
    const [m] = await tx.select().from(match).where(eq(match.id, view.match.id)).for("update");
    if (groupId && (await admitToGroup(tx, groupId, me, [...teams.team1, ...teams.team2]))) return false;
    const [{ maxNo }] = await tx
      .select({ maxNo: sql<number>`coalesce(max(${matchRevision.revisionNo}), 0)::int` })
      .from(matchRevision)
      .where(eq(matchRevision.matchId, m.id));
    if (m.currentRevisionId) {
      await tx.update(matchRevision).set({ supersededAt: now }).where(eq(matchRevision.id, m.currentRevisionId));
    }
    const [rev] = await tx
      .insert(matchRevision)
      .values({
        matchId: m.id,
        revisionNo: maxNo + 1,
        proposedByPlayerId: me.id,
        deadlineAt: deadlineFrom(now, autoApproveHours()),
        note: parsed.data.note || null,
        endedEarly: parsed.data.endedEarly,
        players: teams,
        ...resultColumns(result),
      })
      .returning({ id: matchRevision.id });
    await tx.insert(matchSet).values(setRows(rev.id, sets));
    await tx.delete(matchPlayer).where(eq(matchPlayer.matchId, m.id));
    await tx.insert(matchPlayer).values(playerRows(m.id, teams));
    await tx
      .update(match)
      .set({
        currentRevisionId: rev.id,
        format: parsed.data.format,
        endedEarly: parsed.data.endedEarly,
        status: "pending",
        confirmedAt: null,
      })
      .where(eq(match.id, m.id));
    return true;
  });
  if (!admitted) return { ok: false, error: { code: "not_in_group" } };
  const status = (await refreshStatus(view.match.id)) ?? "pending";
  if (view.match.status === "confirmed" && status !== "confirmed") await recomputeRatingsSafely();
  return { ok: true, status };
}

export const matchGroupSchema = z.object({ groupId: z.uuid().nullable() });

/**
 * Move a match into a group, to another group, or out of its group
 * (docs/design.md section 9). The result, votes and ratings stay as they are;
 * only group leaderboards change. The new group's membership rule applies:
 * `me` and every registered player must be members, guests are added.
 */
export async function setMatchGroup(me: Player, view: MatchView, raw: unknown): Promise<Result> {
  const parsed = matchGroupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "invalid_input" } };
  const { groupId } = parsed.data;
  const { voterIds } = await loadConfirmation(view);
  const denied = canChangeMatchGroup(view.match.status, voterIds, me.id);
  if (denied) return { ok: false, error: { code: denied } };
  if (groupId === view.match.groupId) return { ok: true, status: view.match.status };

  const players = [...view.revision.players.team1, ...view.revision.players.team2];
  const admitted = await getDb().transaction(async (tx) => {
    if (groupId && (await admitToGroup(tx, groupId, me, players))) return false;
    await tx.update(match).set({ groupId }).where(eq(match.id, view.match.id));
    return true;
  });
  if (!admitted) return { ok: false, error: { code: "not_in_group" } };
  return { ok: true, status: view.match.status };
}

export async function voidMatch(me: Player, view: MatchView, isAdmin: boolean): Promise<Result> {
  const denied = canVoid(view.match.status, { isCreator: view.match.createdByPlayerId === me.id, isAdmin });
  if (denied) return { ok: false, error: { code: denied } };
  await getDb().update(match).set({ status: "void", confirmedAt: null }).where(eq(match.id, view.match.id));
  if (view.match.status === "confirmed") await recomputeRatingsSafely();
  return { ok: true, status: "void" };
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

/** Ids of pending/disputed matches where I can still vote (I'm a voter, not the proposer, not voted). */
export async function matchesToConfirm(me: Player): Promise<string[]> {
  if (!me.userId) return [];
  const rows = await getDb().execute<{ id: string }>(sql`
    select m.id
    from ${match} m
    join ${matchRevision} r on r.id = m.current_revision_id
    join ${matchPlayer} mp on mp.match_id = m.id and mp.player_id = ${me.id}
    left join ${matchVote} v on v.revision_id = r.id and v.player_id = ${me.id}
    where m.status in ('pending', 'disputed')
      and r.proposed_by_player_id <> ${me.id}
      and v.player_id is null
    order by m.played_on desc, m.created_at desc
  `);
  return rows.map((r) => r.id);
}

// ---------------------------------------------------------------------------
// Fresh reads: match views with passed deadlines applied
// ---------------------------------------------------------------------------

export async function getFreshMatchView(id: string): Promise<MatchView | null> {
  const view = await getMatchView(id);
  if (view) await refreshDueViews([view]);
  return view;
}

export async function listFreshMatchesForPlayer(
  playerId: string,
  options: Parameters<typeof listMatchesForPlayer>[1] = {},
): Promise<MatchView[]> {
  const views = await listMatchesForPlayer(playerId, options);
  await refreshDueViews(views);
  return options.status ? views.filter((v) => v.match.status === options.status) : views;
}

export async function getMatchViews(ids: string[]): Promise<MatchView[]> {
  const views = (await Promise.all(ids.map((id) => getFreshMatchView(id)))).filter((v): v is MatchView => !!v);
  return views;
}
