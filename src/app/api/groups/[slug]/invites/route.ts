import { apiError, readJson, withUser } from "@/lib/api";
import { createInvite, loadGroup } from "@/lib/groups";

/** POST /api/groups/:slug/invites {days?: 1|7|30|null, maxUses?: number|null} (owners and admins) */
export function POST(request: Request, ctx: RouteContext<"/api/groups/[slug]/invites">) {
  return withUser(async (me) => {
    const { slug } = await ctx.params;
    const view = await loadGroup(decodeURIComponent(slug), me.player);
    if (!view) return apiError(404, "not_found", "No such group, or you are not a member.");
    const res = await createInvite(me.player, view.group.id, await readJson(request));
    if (!res.ok) return apiError(res.error === "not_allowed" ? 403 : 400, res.error, "Could not create the invite.");
    return Response.json({ token: res.token, path: `/groups/join/${res.token}` }, { status: 201 });
  });
}
