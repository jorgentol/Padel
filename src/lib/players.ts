import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { player, type Player } from "@/db/schema";
import { handleCandidates } from "@/domain/handle";

interface UserLike {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

async function handleTaken(handle: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: player.id })
    .from(player)
    .where(sql`lower(${player.handle}) = ${handle.toLowerCase()}`)
    .limit(1);
  return rows.length > 0;
}

export async function getPlayerByUserId(userId: string): Promise<Player | undefined> {
  const [row] = await getDb().select().from(player).where(eq(player.userId, userId)).limit(1);
  return row;
}

/**
 * Return the user's player profile, creating it on first login: display name
 * from the provider, a unique handle derived from it, avatar from the provider.
 */
export async function ensurePlayerForUser(u: UserLike): Promise<Player> {
  const existing = await getPlayerByUserId(u.id);
  if (existing) return existing;

  const displayName = u.name.trim() || u.email.split("@")[0];
  const fallback = u.email.split("@")[0];

  for (const handle of handleCandidates(displayName, fallback)) {
    if (await handleTaken(handle)) continue;
    const [created] = await getDb()
      .insert(player)
      .values({ userId: u.id, displayName, handle, avatarUrl: u.image ?? null })
      .onConflictDoNothing()
      .returning();
    if (created) return created;
    // Lost a race: either the handle or this user's profile was just created.
    const again = await getPlayerByUserId(u.id);
    if (again) return again;
  }
  /* c8 ignore next */
  throw new Error("unreachable");
}
