import { apiError, withUser } from "@/lib/api";
import { searchPlayers } from "@/lib/matches";

export function GET(request: Request) {
  return withUser(async (me) => {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    if (q.length > 60) return apiError(400, "invalid_query", "Query too long.");
    return Response.json({ players: await searchPlayers(me.player, q) });
  });
}
