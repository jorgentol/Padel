import { apiError, withUser } from "@/lib/api";
import { loadGroup } from "@/lib/groups";

/** GET /api/groups/:slug (members only) */
export function GET(_request: Request, ctx: RouteContext<"/api/groups/[slug]">) {
  return withUser(async (me) => {
    const { slug } = await ctx.params;
    const view = await loadGroup(decodeURIComponent(slug), me.player);
    if (!view) return apiError(404, "not_found", "No such group, or you are not a member.");
    return Response.json({
      group: { id: view.group.id, name: view.group.name, slug: view.group.slug },
      myRole: view.myRole,
      members: view.members.map((m) => ({
        id: m.id,
        displayName: m.displayName,
        handle: m.handle,
        role: m.role,
        guest: m.userId === null,
        mmr: m.mmr,
      })),
    });
  });
}
