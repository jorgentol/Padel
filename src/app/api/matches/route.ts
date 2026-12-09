import { z } from "zod";
import { apiError, readJson, withUser } from "@/lib/api";
import { getFreshMatchView, listFreshMatchesForPlayer } from "@/lib/confirmation";
import { createMatch, MATCH_STATUSES } from "@/lib/matches";
import { serializeMatch } from "@/lib/match-json";

const query = z.object({
  status: z.enum(MATCH_STATUSES).optional(),
  playerId: z.uuid().optional(),
});

export function GET(request: Request) {
  return withUser(async (me) => {
    const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return apiError(400, "invalid_query", "Invalid status or playerId.");
    const views = await listFreshMatchesForPlayer(parsed.data.playerId ?? me.player.id, { status: parsed.data.status });
    return Response.json({ matches: views.map(serializeMatch) });
  });
}

export function POST(request: Request) {
  return withUser(async (me) => {
    const result = await createMatch(me.player, await readJson(request));
    if (!result.ok) {
      const { error } = result;
      return Response.json(
        {
          error: {
            code: error.code,
            message: "The match could not be saved.",
            ...(error.code === "invalid_score" ? { details: error.result.errors } : {}),
          },
        },
        { status: 400 },
      );
    }
    const view = await getFreshMatchView(result.id);
    return Response.json({ match: view ? serializeMatch(view) : { id: result.id } }, { status: 201 });
  });
}
