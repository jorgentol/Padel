import { apiError, withUser } from "@/lib/api";
import { getFreshMatchView, voidMatch } from "@/lib/confirmation";
import { serializeMatch } from "@/lib/match-json";

export function POST(_request: Request, ctx: RouteContext<"/api/matches/[id]/void">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const view = await getFreshMatchView(id);
    if (!view) return apiError(404, "not_found", "Match not found.");
    const result = await voidMatch(me.player, view, me.isAdmin);
    if (!result.ok) {
      const status = result.error.code === "invalid_input" || result.error.code === "invalid_score" ? 400 : 403;
      return apiError(status, result.error.code, "Not allowed or not valid.");
    }
    const fresh = await getFreshMatchView(id);
    return Response.json({ match: fresh ? serializeMatch(fresh) : null });
  });
}
