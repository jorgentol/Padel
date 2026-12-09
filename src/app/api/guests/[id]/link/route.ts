import { z } from "zod";
import { apiError, readJson, withUser } from "@/lib/api";
import { requestLink } from "@/lib/guests";

const body = z.object({ targetPlayerId: z.uuid() });

export function POST(request: Request, ctx: RouteContext<"/api/guests/[id]/link">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const parsed = body.safeParse(await readJson(request));
    if (!parsed.success || !z.uuid().safeParse(id).success) return apiError(400, "invalid_input", "targetPlayerId must be a player id.");
    const result = await requestLink(me.player, id, parsed.data.targetPlayerId);
    if (!result.ok) return apiError(result.error === "not_found" ? 404 : 409, result.error, "The link request could not be created.");
    return Response.json({ requestId: result.id }, { status: 201 });
  });
}
