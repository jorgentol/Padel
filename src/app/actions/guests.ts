"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requestLink, resolveLink } from "@/lib/guests";
import { requireUser } from "@/lib/session";

export type GuestActionResult = { ok: true } | { ok: false; error: string };

export async function requestLinkAction(guestId: string, targetPlayerId: string): Promise<GuestActionResult> {
  const me = await requireUser();
  if (!z.uuid().safeParse(guestId).success || !z.uuid().safeParse(targetPlayerId).success) return { ok: false, error: "not_found" };
  const res = await requestLink(me.player, guestId, targetPlayerId);
  revalidatePath("/guests");
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function resolveLinkAction(requestId: string, action: "accept" | "decline" | "cancel"): Promise<GuestActionResult> {
  const me = await requireUser();
  if (!z.uuid().safeParse(requestId).success || !["accept", "decline", "cancel"].includes(action)) {
    return { ok: false, error: "not_found" };
  }
  const res = await resolveLink(me.player, requestId, action);
  revalidatePath("/");
  revalidatePath("/guests");
  revalidatePath("/matches");
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}
