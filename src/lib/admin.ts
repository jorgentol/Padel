import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { grp, guestLinkRequest, match, player, user } from "@/db/schema";

export interface AdminOverview {
  users: number;
  guests: number;
  groups: number;
  matches: Record<string, number>;
}

export async function adminOverview(): Promise<AdminOverview> {
  const db = getDb();
  const [[u], [g], [gr], statuses] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(player).where(sql`${player.userId} is not null and ${player.deletedAt} is null`),
    db.select({ n: sql<number>`count(*)::int` }).from(player).where(sql`${player.userId} is null and ${player.mergedIntoPlayerId} is null`),
    db.select({ n: sql<number>`count(*)::int` }).from(grp),
    db.select({ status: match.status, n: sql<number>`count(*)::int` }).from(match).groupBy(match.status),
  ]);
  return { users: u.n, guests: g.n, groups: gr.n, matches: Object.fromEntries(statuses.map((s) => [s.status, s.n])) };
}

/** Matches that need an admin: disputed ones, newest first. */
export async function disputedMatchIds(limit = 50): Promise<string[]> {
  const rows = await getDb()
    .select({ id: match.id })
    .from(match)
    .where(eq(match.status, "disputed"))
    .orderBy(desc(match.playedOn))
    .limit(limit);
  return rows.map((r) => r.id);
}

export interface AdminUserRow {
  playerId: string;
  displayName: string;
  handle: string;
  email: string;
  mmr: number;
  ratedMatches: number;
  hideFromRankings: boolean;
  joined: Date;
}

export async function adminUsers(limit = 200): Promise<AdminUserRow[]> {
  return getDb()
    .select({
      playerId: player.id,
      displayName: player.displayName,
      handle: player.handle,
      email: user.email,
      mmr: player.mmr,
      ratedMatches: player.ratedMatches,
      hideFromRankings: player.hideFromRankings,
      joined: user.createdAt,
    })
    .from(player)
    .innerJoin(user, eq(user.id, player.userId))
    .orderBy(desc(user.createdAt))
    .limit(limit);
}

export interface AdminLinkRow {
  id: string;
  status: string;
  guest: string;
  target: string;
  resolvedAt: Date | null;
  createdAt: Date;
}

/** Recent guest links (merges), newest first. */
export async function recentGuestLinks(limit = 30): Promise<AdminLinkRow[]> {
  const db = getDb();
  const rows = await db.select().from(guestLinkRequest).orderBy(desc(guestLinkRequest.createdAt)).limit(limit);
  const ids = [...new Set(rows.flatMap((r) => [r.guestPlayerId, r.targetPlayerId]))];
  const names = new Map(
    ids.length
      ? (await db.select({ id: player.id, name: player.displayName }).from(player).where(and(inArray(player.id, ids)))).map((p) => [p.id, p.name])
      : [],
  );
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    guest: names.get(r.guestPlayerId) ?? "?",
    target: names.get(r.targetPlayerId) ?? "?",
    resolvedAt: r.resolvedAt,
    createdAt: r.createdAt,
  }));
}
