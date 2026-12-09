import { PERIODS, SORT_KEYS, winPct, type Period, type SortKey } from "@/domain/stats";
import { apiError, withUser } from "@/lib/api";
import { rankings } from "@/lib/stats";

const summary = (p: { id: string; displayName: string; handle: string; avatarUrl: string | null; mmr: number }) => ({
  id: p.id,
  displayName: p.displayName,
  handle: p.handle,
  avatarUrl: p.avatarUrl,
  mmr: p.mmr,
});

/** GET /api/rankings?sort=games|wins|winpct|diff|mmr&period=all|year|30d&type=players|duos */
export function GET(request: Request) {
  return withUser(async () => {
    const q = new URL(request.url).searchParams;
    const sort = (q.get("sort") ?? "games") as SortKey;
    const period = (q.get("period") ?? "all") as Period;
    const type = q.get("type") ?? "players";
    if (!SORT_KEYS.includes(sort)) return apiError(400, "invalid_sort", "Unknown sort key.");
    if (!PERIODS.includes(period)) return apiError(400, "invalid_period", "Unknown period.");
    if (type !== "players" && type !== "duos") return apiError(400, "invalid_type", "Type must be players or duos.");
    const data = await rankings(sort, period, null);
    const rows =
      type === "players"
        ? data.players.map((r) => ({ position: r.position, player: summary(r.item), ...r.totals, winPct: winPct(r.totals) }))
        : data.duos.map((r) => ({ position: r.position, players: r.item.map(summary), ...r.totals, winPct: winPct(r.totals) }));
    return Response.json({ sort, period, type, rows });
  });
}
