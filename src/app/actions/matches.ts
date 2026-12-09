"use server";

import { revalidatePath } from "next/cache";
import { createGuest, createMatch, guestNameSchema, searchPlayers, type CreateMatchError, type PlayerSummary } from "@/lib/matches";
import { requireUser } from "@/lib/session";

export async function searchPlayersAction(query: string): Promise<PlayerSummary[]> {
  const me = await requireUser();
  return searchPlayers(me.player, typeof query === "string" ? query.slice(0, 60) : "");
}

export async function createGuestAction(name: string): Promise<PlayerSummary | null> {
  const me = await requireUser();
  const parsed = guestNameSchema.safeParse(name);
  if (!parsed.success) return null;
  return createGuest(me.player, parsed.data);
}

export type CreateMatchActionResult = { ok: true; id: string } | { ok: false; error: CreateMatchError["code"] };

export async function createMatchAction(input: unknown): Promise<CreateMatchActionResult> {
  const me = await requireUser();
  const result = await createMatch(me.player, input);
  if (!result.ok) return { ok: false, error: result.error.code };
  revalidatePath("/");
  revalidatePath("/matches");
  return { ok: true, id: result.id };
}
