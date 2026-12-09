"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createGroup, createInvite, joinByToken, removeMember, revokeInvite, setMemberRole } from "@/lib/groups";
import { requireUser } from "@/lib/session";

export type GroupFormState = { error: string | null };

export async function createGroupAction(_prev: GroupFormState, form: FormData): Promise<GroupFormState> {
  const me = await requireUser();
  const res = await createGroup(me.player, form.get("name"));
  if (!res.ok) return { error: res.error };
  redirect(`/groups/${res.slug}`);
}

const idSchema = z.uuid();

export async function createInviteAction(
  groupId: string,
  input: { days: number | null; maxUses: number | null },
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const me = await requireUser();
  if (!idSchema.safeParse(groupId).success) return { ok: false, error: "invalid_input" };
  const res = await createInvite(me.player, groupId, input);
  if (res.ok) revalidatePath("/groups/[slug]", "page");
  return res;
}

export async function revokeInviteAction(inviteId: string): Promise<boolean> {
  const me = await requireUser();
  if (!idSchema.safeParse(inviteId).success) return false;
  const ok = await revokeInvite(me.player, inviteId);
  revalidatePath("/groups/[slug]", "page");
  return ok;
}

const memberSchema = z.object({ groupId: z.uuid(), playerId: z.uuid() });
const roleSchema = z.enum(["owner", "admin", "member"]);

export async function removeMemberAction(groupId: string, playerId: string): Promise<string | null> {
  const me = await requireUser();
  const parsed = memberSchema.safeParse({ groupId, playerId });
  if (!parsed.success) return "invalid_input";
  const error = await removeMember(me.player, groupId, playerId);
  revalidatePath("/groups", "layout");
  return error;
}

export async function setRoleAction(groupId: string, playerId: string, role: string): Promise<string | null> {
  const me = await requireUser();
  const parsed = memberSchema.safeParse({ groupId, playerId });
  const r = roleSchema.safeParse(role);
  if (!parsed.success || !r.success) return "invalid_input";
  const error = await setMemberRole(me.player, groupId, playerId, r.data);
  revalidatePath("/groups/[slug]", "page");
  return error;
}

export async function joinGroupAction(form: FormData): Promise<void> {
  const me = await requireUser();
  const token = String(form.get("token") ?? "").slice(0, 64);
  const res = await joinByToken(me.player, token);
  if (!res.ok) redirect(`/groups/join/${encodeURIComponent(token)}`);
  redirect(`/groups/${res.slug}`);
}
