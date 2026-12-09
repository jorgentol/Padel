"use server";

import { randomBytes } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { player, user as userTable } from "@/db/schema";
import { normalizeHandle, validateHandle, type HandleProblem } from "@/domain/handle";
import { getAuth } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { isLocale, localeCookie } from "@/i18n/locale";

export type SettingsErrorKey = "displayName" | HandleProblem | "taken" | "confirm";

export interface SettingsState {
  ok: boolean;
  errors: Partial<Record<"displayName" | "handle" | "confirm", SettingsErrorKey>>;
}

const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  handle: z.string().transform(normalizeHandle),
  locale: z.string().refine(isLocale),
  hideFromRankings: z.boolean(),
});

export async function updateProfile(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await requireUser();
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    handle: formData.get("handle") ?? "",
    locale: formData.get("locale") ?? "",
    hideFromRankings: formData.get("hideFromRankings") === "on",
  });

  const errors: SettingsState["errors"] = {};
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((i) => i.path[0]));
    if (fields.has("displayName")) errors.displayName = "displayName";
    if (fields.has("handle")) errors.handle = "invalid_characters";
    return { ok: false, errors };
  }
  const data = parsed.data;

  const handleProblem = validateHandle(data.handle);
  if (handleProblem) errors.handle = handleProblem;
  else {
    const clash = await getDb()
      .select({ id: player.id })
      .from(player)
      .where(and(sql`lower(${player.handle}) = ${data.handle}`, ne(player.id, me.player.id)))
      .limit(1);
    if (clash.length > 0) errors.handle = "taken";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  try {
    await getDb()
      .update(player)
      .set({
        displayName: data.displayName,
        handle: data.handle,
        locale: data.locale,
        hideFromRankings: data.hideFromRankings,
      })
      .where(eq(player.id, me.player.id));
  } catch (error) {
    // Unique index race: someone took the handle in the meantime.
    if (String(error).includes("player_handle_uidx")) return { ok: false, errors: { handle: "taken" } };
    throw error;
  }

  (await cookies()).set(localeCookie, data.locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
  });
  return { ok: true, errors: {} };
}

/**
 * Delete the login data and keep the player row as an anonymous
 * "Deleted player", so other people's match history stays intact.
 */
export async function deleteAccount(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await requireUser();
  if (formData.get("confirm") !== "on") return { ok: false, errors: { confirm: "confirm" } };

  await getAuth().api.signOut({ headers: await headers() });
  await getDb().transaction(async (tx) => {
    await tx
      .update(player)
      .set({
        userId: null,
        displayName: "Deleted player",
        handle: `deleted-${randomBytes(4).toString("hex")}`,
        avatarUrl: null,
        locale: null,
        hideFromRankings: true,
        deletedAt: new Date(),
      })
      .where(eq(player.id, me.player.id));
    // Cascades to sessions and linked accounts.
    await tx.delete(userTable).where(eq(userTable.id, me.id));
  });
  redirect("/");
}
