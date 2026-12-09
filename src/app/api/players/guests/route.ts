import { z } from "zod";
import { apiError, readJson, withUser } from "@/lib/api";
import { createGuest, guestNameSchema } from "@/lib/matches";

const body = z.object({ displayName: guestNameSchema });

export function POST(request: Request) {
  return withUser(async (me) => {
    const parsed = body.safeParse(await readJson(request));
    if (!parsed.success) return apiError(400, "invalid_input", "displayName must be 1 to 40 characters.");
    return Response.json({ player: await createGuest(me.player, parsed.data.displayName) }, { status: 201 });
  });
}
