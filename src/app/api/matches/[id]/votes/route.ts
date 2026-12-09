import { apiError, readJson, withUser } from "@/lib/api";
import { getFreshMatchView, castVote } from "@/lib/confirmation";
import { serializeMatch } from "@/lib/match-json";

export function POST(request: Request, ctx: RouteContext<"/api/matches/[id]/votes">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const view = await getFreshMatchView(id);
    if (!view) return apiError(404, "not_found", "Match not found.");
    const result = await castVote(me.player, view, await readJson(request));
    if (!result.ok) {
      const status = result.error.code === "invalid_input" || result.error.code === "invalid_score" ? 400 : 403;
      return apiError(status, result.error.code, "Not allowed or not valid.");
    }
    const fresh = await getFreshMatchView(id);
    return Response.json({ match: fresh ? serializeMatch(fresh) : null });
  });
}
