import { z } from "zod";
import { apiError, readJson, withUser } from "@/lib/api";
import { mergeGuests } from "@/lib/guests";

const body = z.object({ intoGuestId: z.uuid() });

/** Merge my guest :id into another guest of mine (the same person added twice). */
export function POST(request: Request, ctx: RouteContext<"/api/guests/[id]/merge">) {
  return withUser(async (me) => {
    const { id } = await ctx.params;
    const parsed = body.safeParse(await readJson(request));
    if (!parsed.success || !z.uuid().safeParse(id).success) return apiError(400, "invalid_input", "intoGuestId must be a player id.");
    const result = await mergeGuests(me.player, id, parsed.data.intoGuestId);
    if (!result.ok) return apiError(result.error === "not_found" ? 404 : 409, result.error, "The guests could not be merged.");
    return Response.json({ mergedInto: parsed.data.intoGuestId });
  });
}
