"use server";

import { revalidatePath } from "next/cache";
import { castVote, getFreshMatchView, proposeRevision, setMatchGroup, voidMatch } from "@/lib/confirmation";
import { requireUser } from "@/lib/session";

export type ConfirmationActionResult = { ok: true } | { ok: false; error: string };

function done(matchId: string) {
  revalidatePath("/");
  revalidatePath("/matches");
  revalidatePath(`/matches/${matchId}`);
}

export async function voteAction(matchId: string, vote: "approve" | "object", comment?: string): Promise<ConfirmationActionResult> {
  const me = await requireUser();
  const view = await getFreshMatchView(matchId);
  if (!view) return { ok: false, error: "not_found" };
  const result = await castVote(me.player, view, { vote, comment });
  if (!result.ok) return { ok: false, error: result.error.code };
  done(matchId);
  return { ok: true };
}

export async function proposeEditAction(matchId: string, input: unknown): Promise<ConfirmationActionResult> {
  const me = await requireUser();
  const view = await getFreshMatchView(matchId);
  if (!view) return { ok: false, error: "not_found" };
  const result = await proposeRevision(me.player, view, input);
  if (!result.ok) return { ok: false, error: result.error.code };
  done(matchId);
  return { ok: true };
}

export async function voidAction(matchId: string): Promise<ConfirmationActionResult> {
  const me = await requireUser();
  const view = await getFreshMatchView(matchId);
  if (!view) return { ok: false, error: "not_found" };
  const result = await voidMatch(me.player, view, me.isAdmin);
  if (!result.ok) return { ok: false, error: result.error.code };
  done(matchId);
  return { ok: true };
}

export async function setMatchGroupAction(matchId: string, groupId: string | null): Promise<ConfirmationActionResult> {
  const me = await requireUser();
  const view = await getFreshMatchView(matchId);
  if (!view) return { ok: false, error: "not_found" };
  const result = await setMatchGroup(me.player, view, { groupId });
  if (!result.ok) return { ok: false, error: result.error.code };
  done(matchId);
  revalidatePath("/groups/[slug]", "page");
  return { ok: true };
}
