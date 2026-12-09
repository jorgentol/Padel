import type { Player } from "@/db/schema";

/** Name to show for a player; deleted accounts get a translated placeholder. */
export function playerName(p: Pick<Player, "displayName" | "deletedAt">, deletedLabel: string): string {
  return p.deletedAt ? deletedLabel : p.displayName;
}
