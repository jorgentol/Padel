// Groups (docs/design.md section 9): roles, invites and group matches.
// Pure functions, no I/O.

import type { MatchStatus } from "@/domain/confirmation";
import { handleCandidates } from "@/domain/handle";

export type GroupRole = "owner" | "admin" | "member";

export const GROUP_NAME_MAX = 60;

/** Slug candidates for a new group, like handles: "Padel Vrijdag" -> padel-vrijdag, padel-vrijdag-2, ... */
export function groupSlugCandidates(name: string): Generator<string> {
  return handleCandidates(name, "group");
}

export const canManage = (role: GroupRole | null): boolean => role === "owner" || role === "admin";

export type MemberError = "not_allowed" | "last_owner";

/**
 * May `actor` remove `target` from the group? Anyone may leave, except the
 * last owner. Owners remove anyone; admins remove only members.
 */
export function canRemove(
  actor: { id: string; role: GroupRole | null },
  target: { id: string; role: GroupRole },
  ownerCount: number,
): MemberError | null {
  if (target.role === "owner" && ownerCount <= 1) return "last_owner";
  if (actor.id === target.id) return null;
  if (actor.role === "owner") return null;
  if (actor.role === "admin" && target.role === "member") return null;
  return "not_allowed";
}

/** Only owners change roles; the last owner cannot step down. */
export function canSetRole(
  actorRole: GroupRole | null,
  target: { role: GroupRole },
  next: GroupRole,
  ownerCount: number,
): MemberError | null {
  if (actorRole !== "owner") return "not_allowed";
  if (target.role === "owner" && next !== "owner" && ownerCount <= 1) return "last_owner";
  return null;
}

export interface InviteState {
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
  revokedAt: Date | null;
}

export type InviteProblem = "revoked" | "expired" | "used_up";

export function inviteProblem(invite: InviteState, now: Date): InviteProblem | null {
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt && invite.expiresAt <= now) return "expired";
  if (invite.maxUses !== null && invite.uses >= invite.maxUses) return "used_up";
  return null;
}

export const INVITE_DAYS = [1, 7, 30, null] as const;

export function inviteExpiry(now: Date, days: number | null): Date | null {
  return days === null ? null : new Date(now.getTime() + days * 86_400_000);
}

/**
 * A group match must have all participants in the group. Registered players
 * who are not members make it invalid; guests are added automatically.
 */
export function groupMatchCheck(
  memberIds: ReadonlySet<string>,
  participants: readonly { id: string; isGuest: boolean }[],
): { notMembers: string[]; guestsToAdd: string[] } {
  const outside = participants.filter((p) => !memberIds.has(p.id));
  return {
    notMembers: outside.filter((p) => !p.isGuest).map((p) => p.id),
    guestsToAdd: outside.filter((p) => p.isGuest).map((p) => p.id),
  };
}

export type MatchGroupDenied = "match_void" | "not_a_participant";

/**
 * May `playerId` move an existing match into a group, to another group, or
 * out of its group? Any registered participant may, unless the match is void.
 * The new group's membership rule (groupMatchCheck) applies on top.
 */
export function canChangeMatchGroup(
  status: MatchStatus,
  participantIds: readonly string[],
  playerId: string,
): MatchGroupDenied | null {
  if (status === "void") return "match_void";
  if (!participantIds.includes(playerId)) return "not_a_participant";
  return null;
}
