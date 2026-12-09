import { PERIODS, gameDiff, winPct, type Period, type Totals } from "@/domain/stats";
import { apiError, withUser } from "@/lib/api";
import { ratingHistory } from "@/lib/mmr";
import { findProfile, playerStats } from "@/lib/stats";

const withPct = (t: Totals) => ({ ...t, winPct: winPct(t), gameDiff: gameDiff(t) });
const ref = (p: { id: string; displayName: string; handle: string }) => ({ id: p.id, displayName: p.displayName, handle: p.handle });

/** GET /api/players/:handle/stats?period=all|year|30d */
export function GET(request: Request, ctx: RouteContext<"/api/players/[handle]/stats">) {
  return withUser(async (me) => {
    const { handle } = await ctx.params;
    const period = (new URL(request.url).searchParams.get("period") ?? "all") as Period;
    if (!PERIODS.includes(period)) return apiError(400, "invalid_period", "Unknown period.");
    const found = await findProfile(decodeURIComponent(handle), me.player.id);
    if (found.kind === "missing") return apiError(404, "not_found", "No such player.");
    if (found.kind === "moved") return apiError(404, "moved", `This guest is now @${found.handle}.`);
    const s = await playerStats(found.player.id, period);
    return Response.json({
      player: ref(found.player),
      mmr: { value: found.player.mmr, ratedMatches: found.player.ratedMatches, history: await ratingHistory(found.player.id) },
      period,
      totals: withPct(s.totals),
      form: s.mine.slice(0, 5).map((r) => r.outcome),
      bestPartner: s.best ? { player: ref(s.best.player), ...withPct(s.best.totals) } : null,
      partners: s.partners.map((r) => ({ player: ref(r.player), ...withPct(r.totals) })),
      opponents: s.opponents.map((r) => ({ player: ref(r.player), ...withPct(r.totals) })),
      matches: s.mine.map((r) => r.matchId),
    });
  });
}
