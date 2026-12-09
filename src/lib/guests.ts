import "server-only";
import { moveMemberships } from "@/lib/groups";
import { recomputeRatingsSafely } from "@/lib/mmr";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { guestLinkRequest, matchPlayer, matchRevision, player, type Player } from "@/db/schema";
import {
  canRequestLink,
  canResolve,
  playsTogether,
  replacePlayer,
  statusAfter,
  type LinkAction,
  type RequestDenied,
  type ResolveDenied,
} from "@/domain/guests";

export interface GuestRow {
  id: string;
  displayName: string;
  handle: string;
  matches: number;
  pending: { requestId: string; targetName: string; targetHandle: string } | null;
}

/** My guest history: guests I created that are not linked yet, most used first. */
export async function listMyGuests(me: Player): Promise<GuestRow[]> {
  const rows = await getDb().execute<{
    id: string;
    display_name: string;
    handle: string;
    matches: number;
    request_id: string | null;
    target_name: string | null;
    target_handle: string | null;
  }>(sql`
    select g.id, g.display_name, g.handle,
           (select count(*)::int from ${matchPlayer} mp where mp.player_id = g.id) as matches,
           r.id as request_id, t.display_name as target_name, t.handle as target_handle
    from ${player} g
    left join ${guestLinkRequest} r on r.guest_player_id = g.id and r.status = 'pending'
    left join ${player} t on t.id = r.target_player_id
    where g.created_by_player_id = ${me.id}
      and g.user_id is null and g.merged_into_player_id is null and g.deleted_at is null
    order by matches desc, g.display_name
  `);
  return rows.map((r) => ({
    id: r.id,
    displayName: r.display_name,
    handle: r.handle,
    matches: r.matches,
    pending: r.request_id ? { requestId: r.request_id, targetName: r.target_name ?? "", targetHandle: r.target_handle ?? "" } : null,
  }));
}

export interface IncomingRequest {
  id: string;
  guestName: string;
  requesterName: string;
  matches: number;
}

/** Link requests waiting for me (I am the account owner). */
export async function incomingRequests(me: Player): Promise<IncomingRequest[]> {
  const rows = await getDb().execute<{ id: string; guest_name: string; requester_name: string; matches: number }>(sql`
    select r.id, g.display_name as guest_name, q.display_name as requester_name,
           (select count(*)::int from ${matchPlayer} mp where mp.player_id = g.id) as matches
    from ${guestLinkRequest} r
    join ${player} g on g.id = r.guest_player_id
    join ${player} q on q.id = r.requested_by_player_id
    where r.target_player_id = ${me.id} and r.status = 'pending'
    order by r.created_at
  `);
  return rows.map((r) => ({ id: r.id, guestName: r.guest_name, requesterName: r.requester_name, matches: r.matches }));
}

export type LinkError = RequestDenied | ResolveDenied | "not_found" | "already_requested" | "plays_together";

export async function requestLink(
  me: Player,
  guestId: string,
  targetPlayerId: string,
): Promise<{ ok: true; id: string } | { ok: false; error: LinkError }> {
  const db = getDb();
  const found = await db.select().from(player).where(inArray(player.id, [guestId, targetPlayerId]));
  const guest = found.find((p) => p.id === guestId);
  const target = found.find((p) => p.id === targetPlayerId);
  if (!guest || !target) return { ok: false, error: "not_found" };
  const denied = canRequestLink(me.id, guest, target);
  if (denied) return { ok: false, error: denied };
  if (await conflictingMatch(guestId, targetPlayerId)) return { ok: false, error: "plays_together" };

  const [created] = await db
    .insert(guestLinkRequest)
    .values({ guestPlayerId: guestId, targetPlayerId, requestedByPlayerId: me.id })
    .onConflictDoNothing()
    .returning({ id: guestLinkRequest.id });
  if (!created) return { ok: false, error: "already_requested" };
  return { ok: true, id: created.id };
}

/** A match in which both players appear (they can't be the same person). */
async function conflictingMatch(a: string, b: string): Promise<string | null> {
  const rows = await getDb()
    .select({ matchId: matchPlayer.matchId })
    .from(matchPlayer)
    .where(inArray(matchPlayer.playerId, [a, b]))
    .groupBy(matchPlayer.matchId)
    .having(sql`count(*) > 1`)
    .limit(1);
  return rows[0]?.matchId ?? null;
}

export async function resolveLink(
  me: Player,
  requestId: string,
  action: LinkAction,
): Promise<{ ok: true } | { ok: false; error: LinkError }> {
  const db = getDb();
  const [request] = await db.select().from(guestLinkRequest).where(eq(guestLinkRequest.id, requestId)).limit(1);
  if (!request) return { ok: false, error: "not_found" };
  const denied = canResolve(request, me.id, action);
  if (denied) return { ok: false, error: denied };
  if (action === "accept" && (await conflictingMatch(request.guestPlayerId, request.targetPlayerId))) {
    return { ok: false, error: "plays_together" };
  }

  await db.transaction(async (tx) => {
    const now = new Date();
    const updated = await tx
      .update(guestLinkRequest)
      .set({ status: statusAfter(action), resolvedAt: now })
      .where(and(eq(guestLinkRequest.id, requestId), eq(guestLinkRequest.status, "pending")))
      .returning({ id: guestLinkRequest.id });
    if (updated.length === 0 || action !== "accept") return;

    const guestId = request.guestPlayerId;
    const targetId = request.targetPlayerId;
    // Every revision snapshot that mentions the guest.
    const revisions = await tx
      .select({ id: matchRevision.id, players: matchRevision.players })
      .from(matchRevision)
      .where(sql`${matchRevision.players}::text like ${`%${guestId}%`}`);
    for (const r of revisions) {
      if (playsTogether(r.players, guestId, targetId)) continue; // old revision with both: leave history as it was
      await tx.update(matchRevision).set({ players: replacePlayer(r.players, guestId, targetId) }).where(eq(matchRevision.id, r.id));
    }
    await tx.update(matchPlayer).set({ playerId: targetId }).where(eq(matchPlayer.playerId, guestId));
    await moveMemberships(tx, guestId, targetId);
    await tx
      .update(player)
      .set({ mergedIntoPlayerId: targetId, claimedAt: now })
      .where(and(eq(player.id, guestId), isNull(player.mergedIntoPlayerId)));
  });
  if (action === "accept") await recomputeRatingsSafely();
  return { ok: true };
}

export async function myOutgoingRequests(me: Player) {
  return getDb()
    .select()
    .from(guestLinkRequest)
    .where(eq(guestLinkRequest.requestedByPlayerId, me.id))
    .orderBy(desc(guestLinkRequest.createdAt))
    .limit(20);
}
