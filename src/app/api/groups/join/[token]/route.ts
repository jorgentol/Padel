import { apiError, withUser } from "@/lib/api";
import { joinByToken } from "@/lib/groups";

/** POST /api/groups/join/:token */
export function POST(_request: Request, ctx: RouteContext<"/api/groups/join/[token]">) {
  return withUser(async (me) => {
    const { token } = await ctx.params;
    const res = await joinByToken(me.player, decodeURIComponent(token).slice(0, 64));
    if (!res.ok) return apiError(res.error === "not_found" ? 404 : 410, res.error, "This invite does not work.");
    return Response.json({ slug: res.slug });
  });
}
