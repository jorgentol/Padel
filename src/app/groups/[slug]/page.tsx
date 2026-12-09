import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { parseBoardParams, RankingBoard } from "@/components/RankingBoard";
import { SiteHeader } from "@/components/SiteHeader";
import { canManage } from "@/domain/groups";
import { getMatchViews } from "@/lib/confirmation";
import { activeInvites, groupMatchIds, loadGroup } from "@/lib/groups";
import { requireUser } from "@/lib/session";
import { rankings } from "@/lib/stats";
import { InviteBox, MemberList } from "./GroupAdmin";

const MIN_MATCHES = 3;

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[slug]">) {
  const me = await requireUser();
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const view = await loadGroup(decodeURIComponent(slug), me.player);
  if (!view) notFound();
  const { group, myRole, members, ownerCount } = view;
  const { sort, period, type } = parseBoardParams(query);
  const manager = canManage(myRole);
  const [t, data, matchIds, invites] = await Promise.all([
    getTranslations("groups"),
    rankings(sort, period, group.id, MIN_MATCHES),
    groupMatchIds(group.id),
    manager ? activeInvites(group.id) : Promise.resolve([]),
  ]);
  const views = await getMatchViews(matchIds);

  return (
    <main className="wrap wide">
      <SiteHeader />
      <header className="stackhead">
        <h1>{group.name}</h1>
        <p className="hint">
          {t("members", { count: members.length })} · {t(`role.${myRole}`)}
        </p>
      </header>
      <Link href={`/matches/new?group=${group.id}`} className="button primary">
        {t("addMatch")}
      </Link>

      <div className="section">{t("leaderboard")}</div>
      <RankingBoard data={data} basePath={`/groups/${group.slug}`} sort={sort} period={period} type={type} meId={me.player.id} minMatches={MIN_MATCHES} />

      <div className="section">{t("recent")}</div>
      <div className="archive">
        {views.length === 0 ? <p className="hint">{t("noMatches")}</p> : null}
        {views.map((v) => (
          <MatchCard key={v.match.id} view={v} meId={me.player.id} />
        ))}
      </div>

      <div className="section">{t("memberList")}</div>
      <MemberList
        groupId={group.id}
        meId={me.player.id}
        myRole={myRole}
        ownerCount={ownerCount}
        members={members.map((m) => ({ id: m.id, displayName: m.displayName, handle: m.handle, role: m.role, guest: m.userId === null, mmr: m.mmr }))}
      />

      {manager ? (
        <>
          <div className="section">{t("invite")}</div>
          <InviteBox
            groupId={group.id}
            invites={invites.map((i) => ({ id: i.id, token: i.token, uses: i.uses, maxUses: i.maxUses, expiresAt: i.expiresAt?.toISOString() ?? null }))}
          />
        </>
      ) : null}
      <BottomNav active="rankings" />
    </main>
  );
}
