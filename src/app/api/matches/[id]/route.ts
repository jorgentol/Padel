import { apiError, withUser } from "@/lib/api";
import { getMatchView } from "@/lib/matches";
import { serializeMatch } from "@/lib/match-json";

export function GET(_request: Request, ctx: RouteContext<"/api/matches/[id]">) {
  return withUser(async () => {
    const { id } = await ctx.params;
    const view = await getMatchView(id);
    if (!view) return apiError(404, "not_found", "Match not found.");
    return Response.json({ match: serializeMatch(view) });
  });
}
