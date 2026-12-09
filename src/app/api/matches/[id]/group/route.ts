import { apiError, readJson, withUser } from "@/lib/api";
import { getFreshMatchView, setMatchGroup } from "@/lib/confirmation";
import { serializeMatch } from "@/lib/match-json";

/** Move a match into a group or out of it: body `{ "groupId": "<uuid>" | null }`. */
export function PUT(request: Request, ctx: RouteContext<"/api/matches/[id]/group">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const view = await getFreshMatchView(id);
    if (!view) return apiError(404, "not_found", "Match not found.");
    const result = await setMatchGroup(me.player, view, await readJson(request));
    if (!result.ok) {
      const status = result.error.code === "invalid_input" ? 400 : 403;
      return apiError(status, result.error.code, "Not allowed or not valid.");
    }
    const fresh = await getFreshMatchView(id);
    return Response.json({ match: fresh ? serializeMatch(fresh) : null });
  });
}
