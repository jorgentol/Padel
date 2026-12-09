import "server-only";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { match, matchRevision, player, ratingEvent } from "@/db/schema";
import { replay, type RatedMatchInput } from "@/domain/mmr";

/**
 * Rebuild all ratings by replaying every confirmed match in play order
 * (docs/design.md section 8a). Serialised with a transaction advisory lock.
 */
export async function recomputeRatings(): Promise<{ matches: number; players: number }> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(727002)`);
    const rows = await tx
      .select({
        matchId: match.id,
        players: matchRevision.players,
        team1Games: matchRevision.team1Games,
        team2Games: matchRevision.team2Games,
        winner: matchRevision.winner,
      })
      .from(match)
      .innerJoin(matchRevision, eq(matchRevision.id, match.currentRevisionId))
      .where(and(eq(match.status, "confirmed"), isNotNull(matchRevision.team1Sets)))
      .orderBy(asc(match.playedOn), sql`${match.playedAt} asc nulls last`, sql`${match.confirmedAt} asc nulls last`, asc(match.id));
    const inputs: RatedMatchInput[] = rows.map((r) => ({
      matchId: r.matchId,
      team1: r.players.team1,
      team2: r.players.team2,
      team1Games: r.team1Games ?? 0,
      team2Games: r.team2Games ?? 0,
      winner: r.winner === 1 || r.winner === 2 ? r.winner : null,
    }));
    const { ratings, events } = replay(inputs);

    await tx.delete(ratingEvent);
    for (let i = 0; i < events.length; i += 1000) {
      await tx.insert(ratingEvent).values(events.slice(i, i + 1000).map((e, j) => ({ ...e, seq: i + j })));
    }
    await tx.update(player).set({ mmr: 1000, ratedMatches: 0 }).where(sql`${player.ratedMatches} <> 0 or ${player.mmr} <> 1000`);
    for (const [id, r] of ratings) {
      await tx.update(player).set({ mmr: r.mmr, ratedMatches: r.rated }).where(eq(player.id, id));
    }
    return { matches: inputs.length, players: ratings.size };
  });
}

/** Recompute, but never fail the caller's request because of it. */
export async function recomputeRatingsSafely(): Promise<void> {
  try {
    await recomputeRatings();
  } catch (error) {
    console.error("mmr: recompute failed", error);
  }
}

export interface RatingPoint {
  matchId: string;
  playedOn: string;
  mmrAfter: number;
  delta: number;
  calibrating: boolean;
}

/** A player's rating history, oldest first. */
export async function ratingHistory(playerId: string, limit = 50): Promise<RatingPoint[]> {
  const rows = await getDb()
    .select({
      matchId: ratingEvent.matchId,
      playedOn: match.playedOn,
      mmrAfter: ratingEvent.mmrAfter,
      delta: ratingEvent.delta,
      calibrating: ratingEvent.calibrating,
    })
    .from(ratingEvent)
    .innerJoin(match, eq(match.id, ratingEvent.matchId))
    .where(eq(ratingEvent.playerId, playerId))
    .orderBy(desc(ratingEvent.seq))
    .limit(limit);
  return rows.reverse();
}

/** MMR changes of one match, by player id. */
export async function matchRatingChanges(matchId: string): Promise<Map<string, number>> {
  const rows = await getDb()
    .select({ playerId: ratingEvent.playerId, delta: ratingEvent.delta })
    .from(ratingEvent)
    .where(eq(ratingEvent.matchId, matchId));
  return new Map(rows.map((r) => [r.playerId, r.delta]));
}
