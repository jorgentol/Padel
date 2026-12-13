// Guest linking (docs/design.md section 4). Pure functions, no I/O.

export interface Teams {
  team1: [string, string];
  team2: [string, string];
}

export type LinkStatus = "pending" | "accepted" | "declined" | "cancelled";
export type LinkAction = "accept" | "decline" | "cancel";

/** Replace one player by another in a revision's teams snapshot. */
export function replacePlayer(teams: Teams, from: string, to: string): Teams {
  const swap = (id: string) => (id === from ? to : id);
  return {
    team1: [swap(teams.team1[0]), swap(teams.team1[1])],
    team2: [swap(teams.team2[0]), swap(teams.team2[1])],
  };
}

/** True when both players are in this lineup (they can't be merged into one person). */
export function playsTogether(teams: Teams, a: string, b: string): boolean {
  const all = [...teams.team1, ...teams.team2];
  return all.includes(a) && all.includes(b);
}

export type RequestDenied = "not_your_guest" | "not_a_guest" | "already_linked" | "target_not_registered" | "self";

export interface GuestInfo {
  id: string;
  userId: string | null;
  createdByPlayerId: string | null;
  mergedIntoPlayerId: string | null;
}

export interface TargetInfo {
  id: string;
  userId: string | null;
  deletedAt: Date | null;
}

/** May `meId` ask to link `guest` to `target`? */
export function canRequestLink(meId: string, guest: GuestInfo, target: TargetInfo): RequestDenied | null {
  if (guest.userId !== null) return "not_a_guest";
  if (guest.mergedIntoPlayerId !== null) return "already_linked";
  if (guest.createdByPlayerId !== meId) return "not_your_guest";
  if (target.userId === null || target.deletedAt !== null) return "target_not_registered";
  if (target.id === meId) return "self";
  return null;
}

export type ResolveDenied = "not_pending" | "not_allowed";

/** Accept/decline is for the account owner; cancel is for the requester. */
export function canResolve(
  request: { status: LinkStatus; targetPlayerId: string; requestedByPlayerId: string },
  meId: string,
  action: LinkAction,
): ResolveDenied | null {
  if (request.status !== "pending") return "not_pending";
  if (action === "cancel") return request.requestedByPlayerId === meId ? null : "not_allowed";
  return request.targetPlayerId === meId ? null : "not_allowed";
}

export function statusAfter(action: LinkAction): LinkStatus {
  return action === "accept" ? "accepted" : action === "decline" ? "declined" : "cancelled";
}

export type MergeDenied = "not_your_guest" | "not_a_guest" | "already_linked" | "same_guest";

/**
 * May `meId` merge guest `from` into guest `into` (the same person added twice)?
 * Both must be my own unlinked guests; no acceptance is needed because I own both.
 */
export function canMergeGuests(meId: string, from: GuestInfo, into: GuestInfo): MergeDenied | null {
  if (from.id === into.id) return "same_guest";
  for (const g of [from, into]) {
    if (g.userId !== null) return "not_a_guest";
    if (g.mergedIntoPlayerId !== null) return "already_linked";
    if (g.createdByPlayerId !== meId) return "not_your_guest";
  }
  return null;
}
