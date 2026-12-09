import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Player } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { ensurePlayerForUser } from "@/lib/players";
import { isAdminEmail } from "@/lib/providers";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isAdmin: boolean;
  player: Player;
}

/** The signed-in user with their player profile, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const result = await getAuth().api.getSession({ headers: await headers() });
  if (!result) return null;
  const { user } = result;
  const player = await ensurePlayerForUser(user);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    isAdmin: isAdminEmail(user.email),
    player,
  };
});

/** For pages that need a login: redirect to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
