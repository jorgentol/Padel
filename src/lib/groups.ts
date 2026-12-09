import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { groupInvite, groupMember, grp, match, player, type Group, type GroupInvite, type GroupRole, type Player } from "@/db/schema";
import {
  canManage,
  canRemove,
  canSetRole,
  GROUP_NAME_MAX,
  groupMatchCheck,
  groupSlugCandidates,
  inviteExpiry,
  inviteProblem,
  type InviteProblem,
  type MemberError,
} from "@/domain/groups";
import type { PlayerSummary } from "@/lib/matches";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const groupNameSchema = z.string().trim().min(2).max(GROUP_NAME_MAX);
export const inviteSchema = z.object({
  days: z.union([z.literal(1), z.literal(7), z.literal(30), z.null()]).default(7),
  maxUses: z.number().int().min(1).max(500).nullable().default(null),
});

export interface MyGroup {
  id: string;
  name: string;
  slug: string;
  role: GroupRole;
  members: number;
}

export async function myGroups(me: Player): Promise<MyGroup[]> {
  const rows = await getDb()
    .select({
      id: grp.id,
      name: grp.name,
      slug: grp.slug,
      role: groupMember.role,
      members: sql<number>`(select count(*)::int from group_member gm where gm.group_id = ${grp.id})`,
    })
    .from(groupMember)
    .innerJoin(grp, eq(grp.id, groupMember.groupId))
    .where(eq(groupMember.playerId, me.id))
    .orderBy(asc(grp.name));
  return rows;
}

export async function createGroup(me: Player, rawName: unknown): Promise<{ ok: true; slug: string } | { ok: false; error: "invalid_name" }> {
  const parsed = groupNameSchema.safeParse(rawName);
  if (!parsed.success) return { ok: false, error: "invalid_name" };
  const name = parsed.data;
  return getDb().transaction(async (tx) => {
    for (const slug of groupSlugCandidates(name)) {
      const [g] = await tx.insert(grp).values({ name, slug, createdByPlayerId: me.id }).onConflictDoNothing().returning();
      if (!g) continue;
      await tx.insert(groupMember).values({ groupId: g.id, playerId: me.id, role: "owner" });
      return { ok: true as const, slug: g.slug };
    }
    /* c8 ignore next */
    throw new Error("unreachable");
  });
}

export interface GroupMemberView extends PlayerSummary {
  role: GroupRole;
  joinedAt: Date;
  mmr: number;
}

export interface GroupView {
  group: Group;
  myRole: GroupRole;
  members: GroupMemberView[];
  ownerCount: number;
}

/** A group page for one of its members; null for non-members (groups are private). */
export async function loadGroup(slug: string, me: Player): Promise<GroupView | null> {
  const db = getDb();
  const [g] = await db
    .select()
    .from(grp)
    .where(sql`lower(${grp.slug}) = lower(${slug})`)
    .limit(1);
  if (!g) return null;
  const members = await groupMembers(g.id);
  const mine = members.find((m) => m.id === me.id);
  if (!mine) return null;
  return { group: g, myRole: mine.role, members, ownerCount: members.filter((m) => m.role === "owner").length };
}

export async function groupMembers(groupId: string, db: Db | Tx = getDb()): Promise<GroupMemberView[]> {
  return db
    .select({
      id: player.id,
      displayName: player.displayName,
      handle: player.handle,
      avatarUrl: player.avatarUrl,
      userId: player.userId,
      deletedAt: player.deletedAt,
      mmr: player.mmr,
      role: groupMember.role,
      joinedAt: groupMember.joinedAt,
    })
    .from(groupMember)
    .innerJoin(player, eq(player.id, groupMember.playerId))
    .where(eq(groupMember.groupId, groupId))
    .orderBy(sql`case ${groupMember.role} when 'owner' then 0 when 'admin' then 1 else 2 end`, asc(player.displayName));
}

export async function roleIn(groupId: string, playerId: string, db: Db | Tx = getDb()): Promise<GroupRole | null> {
  const [row] = await db
    .select({ role: groupMember.role })
    .from(groupMember)
    .where(and(eq(groupMember.groupId, groupId), eq(groupMember.playerId, playerId)));
  return row?.role ?? null;
}

export async function groupById(id: string): Promise<Pick<Group, "id" | "name" | "slug"> | null> {
  const [g] = await getDb().select({ id: grp.id, name: grp.name, slug: grp.slug }).from(grp).where(eq(grp.id, id)).limit(1);
  return g ?? null;
}

// ---------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------

export async function createInvite(
  me: Player,
  groupId: string,
  raw: unknown,
): Promise<{ ok: true; token: string } | { ok: false; error: "not_allowed" | "invalid_input" }> {
  const parsed = inviteSchema.safeParse(raw ?? {});
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  if (!canManage(await roleIn(groupId, me.id))) return { ok: false, error: "not_allowed" };
  const token = randomBytes(18).toString("base64url");
  await getDb()
    .insert(groupInvite)
    .values({ groupId, token, createdByPlayerId: me.id, expiresAt: inviteExpiry(new Date(), parsed.data.days), maxUses: parsed.data.maxUses });
  return { ok: true, token };
}

export async function activeInvites(groupId: string): Promise<GroupInvite[]> {
  const now = new Date();
  const rows = await getDb()
    .select()
    .from(groupInvite)
    .where(and(eq(groupInvite.groupId, groupId), isNull(groupInvite.revokedAt)))
    .orderBy(desc(groupInvite.createdAt))
    .limit(20);
  return rows.filter((i) => inviteProblem(i, now) === null);
}

export async function revokeInvite(me: Player, inviteId: string): Promise<boolean> {
  const db = getDb();
  const [inv] = await db.select().from(groupInvite).where(eq(groupInvite.id, inviteId));
  if (!inv || !canManage(await roleIn(inv.groupId, me.id))) return false;
  await db.update(groupInvite).set({ revokedAt: new Date() }).where(eq(groupInvite.id, inviteId));
  return true;
}

export interface InviteView {
  group: Pick<Group, "id" | "name" | "slug">;
  problem: InviteProblem | null;
  alreadyMember: boolean;
  members: number;
}

export async function lookupInvite(token: string, me: Player): Promise<InviteView | null> {
  const [row] = await getDb()
    .select({ invite: groupInvite, group: { id: grp.id, name: grp.name, slug: grp.slug } })
    .from(groupInvite)
    .innerJoin(grp, eq(grp.id, groupInvite.groupId))
    .where(eq(groupInvite.token, token))
    .limit(1);
  if (!row) return null;
  const members = await groupMembers(row.group.id);
  return {
    group: row.group,
    problem: inviteProblem(row.invite, new Date()),
    alreadyMember: members.some((m) => m.id === me.id),
    members: members.length,
  };
}

export async function joinByToken(
  me: Player,
  token: string,
): Promise<{ ok: true; slug: string } | { ok: false; error: InviteProblem | "not_found" }> {
  return getDb().transaction(async (tx) => {
    const [inv] = await tx.select().from(groupInvite).where(eq(groupInvite.token, token)).for("update");
    if (!inv) return { ok: false as const, error: "not_found" as const };
    const [g] = await tx.select({ slug: grp.slug }).from(grp).where(eq(grp.id, inv.groupId));
    if (await roleIn(inv.groupId, me.id, tx)) return { ok: true as const, slug: g.slug };
    const problem = inviteProblem(inv, new Date());
    if (problem) return { ok: false as const, error: problem };
    await tx.insert(groupMember).values({ groupId: inv.groupId, playerId: me.id, role: "member" }).onConflictDoNothing();
    await tx.update(groupInvite).set({ uses: inv.uses + 1 }).where(eq(groupInvite.id, inv.id));
    return { ok: true as const, slug: g.slug };
  });
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export async function removeMember(me: Player, groupId: string, playerId: string): Promise<MemberError | "not_found" | null> {
  return getDb().transaction(async (tx) => {
    const members = await groupMembers(groupId, tx);
    const target = members.find((m) => m.id === playerId);
    if (!target) return "not_found";
    const actorRole = members.find((m) => m.id === me.id)?.role ?? null;
    const owners = members.filter((m) => m.role === "owner").length;
    // Guests have no say; whoever manages the group may remove them.
    const denied = canRemove({ id: me.id, role: actorRole }, target, owners);
    if (denied) return denied;
    await tx.delete(groupMember).where(and(eq(groupMember.groupId, groupId), eq(groupMember.playerId, playerId)));
    return null;
  });
}

export async function setMemberRole(me: Player, groupId: string, playerId: string, role: GroupRole): Promise<MemberError | "not_found" | null> {
  return getDb().transaction(async (tx) => {
    const members = await groupMembers(groupId, tx);
    const target = members.find((m) => m.id === playerId);
    if (!target || target.userId === null) return "not_found";
    const actorRole = members.find((m) => m.id === me.id)?.role ?? null;
    const denied = canSetRole(actorRole, target, role, members.filter((m) => m.role === "owner").length);
    if (denied) return denied;
    await tx.update(groupMember).set({ role }).where(and(eq(groupMember.groupId, groupId), eq(groupMember.playerId, playerId)));
    return null;
  });
}

// ---------------------------------------------------------------------------
// Group matches
// ---------------------------------------------------------------------------

export async function memberIds(groupId: string, db: Db | Tx = getDb()): Promise<Set<string>> {
  const rows = await db.select({ id: groupMember.playerId }).from(groupMember).where(eq(groupMember.groupId, groupId));
  return new Set(rows.map((r) => r.id));
}

/**
 * Check the players of a group match: `me` must be a member, registered
 * players must be members, and guests are added to the group (in `tx`).
 */
export async function admitToGroup(
  tx: Tx,
  groupId: string,
  me: Player,
  playerIds: readonly string[],
): Promise<"not_in_group" | null> {
  const members = await memberIds(groupId, tx);
  if (!members.has(me.id)) return "not_in_group";
  const people = await tx.select({ id: player.id, userId: player.userId }).from(player).where(inArray(player.id, [...playerIds]));
  const { notMembers, guestsToAdd } = groupMatchCheck(
    members,
    people.map((p) => ({ id: p.id, isGuest: p.userId === null })),
  );
  if (notMembers.length > 0) return "not_in_group";
  if (guestsToAdd.length > 0) {
    await tx
      .insert(groupMember)
      .values(guestsToAdd.map((id) => ({ groupId, playerId: id, role: "member" as const })))
      .onConflictDoNothing();
  }
  return null;
}

/** Move a linked guest's group memberships to the account (inside the link transaction). */
export async function moveMemberships(tx: Tx, fromPlayerId: string, toPlayerId: string): Promise<void> {
  await tx.execute(sql`
    insert into group_member (group_id, player_id, role, joined_at)
    select group_id, ${toPlayerId}, 'member', joined_at from group_member where player_id = ${fromPlayerId}
    on conflict do nothing`);
  await tx.delete(groupMember).where(eq(groupMember.playerId, fromPlayerId));
}

/** Newest matches of a group (not void). */
export async function groupMatchIds(groupId: string, limit = 10): Promise<string[]> {
  const rows = await getDb()
    .select({ id: match.id })
    .from(match)
    .where(and(eq(match.groupId, groupId), ne(match.status, "void")))
    .orderBy(desc(match.playedOn), desc(match.createdAt))
    .limit(limit);
  return rows.map((r) => r.id);
}
