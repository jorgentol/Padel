import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";
import { BottomNav } from "@/components/BottomNav";
import { MATCH_FORMATS, type MatchFormat } from "@/domain/scoring";
import { getPickablePlayers, recentPlayers, todayIn, type PlayerSummary } from "@/lib/matches";
import { groupMembers, myGroups } from "@/lib/groups";
import { listMyGuests } from "@/lib/guests";
import { requireUser } from "@/lib/session";
import { MatchForm } from "./MatchForm";

// "Save and add another" comes back here with ?date=&format=&players=a,b,c,d
export default async function NewMatchPage({ searchParams }: PageProps<"/matches/new">) {
  const me = await requireUser();
  const [t, params] = await Promise.all([getTranslations("match"), searchParams]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const today = todayIn();
  const date = one(params.date);
  const format = one(params.format);
  const ids = (one(params.players) ?? "").split(",").filter(Boolean).slice(0, 4);

  const [recent, carried, guests, groupList] = await Promise.all([
    recentPlayers(me.player, 8),
    getPickablePlayers(me.player, ids),
    listMyGuests(me.player),
    myGroups(me.player),
  ]);
  const groups = await Promise.all(
    groupList.map(async (g) => ({
      id: g.id,
      name: g.name,
      members: (await groupMembers(g.id))
        .filter((m) => m.deletedAt === null)
        .map(({ id, displayName, handle, avatarUrl, userId, deletedAt }) => ({ id, displayName, handle, avatarUrl, userId, deletedAt })),
    })),
  );
  const groupParam = one(params.group);
  const initialGroupId = groups.some((g) => g.id === groupParam) ? groupParam! : null;
  // Players carried over from "save and add another" may be another member's guest.
  for (const g of groups) for (const m of g.members) if (ids.includes(m.id) && !carried.some((c) => c.id === m.id)) carried.push(m);
  const myGuests: PlayerSummary[] = guests.map((g) => ({
    id: g.id,
    displayName: g.displayName,
    handle: g.handle,
    avatarUrl: null,
    userId: null,
    deletedAt: null,
  }));
  const known = new Map<string, PlayerSummary>(carried.map((p) => [p.id, p]));
  const slots: (PlayerSummary | null)[] =
    ids.length === 4 && ids.includes(me.player.id)
      ? ids.map((id) => known.get(id) ?? null)
      : [me.player, null, null, null];

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("newTitle")}</h1>
      </header>
      {one(params.saved) ? (
        <p className="alert ok" role="status">
          {t("saved")}{" "}
          <a href={`/matches/${encodeURIComponent(one(params.saved) ?? "")}`}>→</a>
        </p>
      ) : null}
      <MatchForm
        meId={me.player.id}
        today={today}
        initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today}
        initialFormat={MATCH_FORMATS.includes(format as MatchFormat) ? (format as MatchFormat) : "best_of_3"}
        initialSlots={slots}
        recent={recent}
        myGuests={myGuests}
        groups={groups}
        initialGroupId={initialGroupId}
      />
      <BottomNav active="add" />
    </main>
  );
}
