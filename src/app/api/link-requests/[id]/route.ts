import { z } from "zod";
import { apiError, readJson, withUser } from "@/lib/api";
import { resolveLink } from "@/lib/guests";

const body = z.object({ action: z.enum(["accept", "decline", "cancel"]) });

export function POST(request: Request, ctx: RouteContext<"/api/link-requests/[id]">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const parsed = body.safeParse(await readJson(request));
    if (!parsed.success || !z.uuid().safeParse(id).success) return apiError(400, "invalid_input", "action must be accept, decline or cancel.");
    const result = await resolveLink(me.player, id, parsed.data.action);
    if (!result.ok) return apiError(result.error === "not_found" ? 404 : 409, result.error, "The request could not be handled.");
    return Response.json({ ok: true });
  });
}
