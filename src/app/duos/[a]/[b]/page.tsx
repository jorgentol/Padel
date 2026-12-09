import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { SiteHeader } from "@/components/SiteHeader";
import { StatTiles } from "@/components/StatTiles";
import { PERIODS, type Period } from "@/domain/stats";
import { getMatchViews } from "@/lib/confirmation";
import { requireUser } from "@/lib/session";
import { duoStats, findProfile } from "@/lib/stats";

export default async function DuoPage({ params, searchParams }: PageProps<"/duos/[a]/[b]">) {
  const me = await requireUser();
  const [{ a, b }, query] = await Promise.all([params, searchParams]);
  const [fa, fb] = await Promise.all([
    findProfile(decodeURIComponent(a), me.player.id),
    findProfile(decodeURIComponent(b), me.player.id),
  ]);
  if (fa.kind === "missing" || fb.kind === "missing") notFound();
  if (fa.kind === "moved" || fb.kind === "moved") {
    redirect(`/duos/${fa.kind === "moved" ? fa.handle : a}/${fb.kind === "moved" ? fb.handle : b}`);
  }
  const [pa, pb] = [fa.player, fb.player];
  if (pa.id === pb.id) notFound();
  const rawPeriod = Array.isArray(query.period) ? query.period[0] : query.period;
  const period: Period = PERIODS.includes(rawPeriod as Period) ? (rawPeriod as Period) : "all";

  const [t, stats] = await Promise.all([getTranslations("stats"), duoStats(pa.id, pb.id, period)]);
  const views = await getMatchViews(stats.mine.slice(0, 20).map((r) => r.matchId));

  return (
    <main className="wrap">
      <SiteHeader />
      <header className="profilehead">
        <Avatar name={pa.displayName} url={pa.avatarUrl} size={48} />
        <Avatar name={pb.displayName} url={pb.avatarUrl} size={48} />
        <div>
          <p className="hint">{t("duoTitle")}</p>
          <h1 className="name">
            <Link href={`/players/${pa.handle}`}>{pa.displayName}</Link> & <Link href={`/players/${pb.handle}`}>{pb.displayName}</Link>
          </h1>
        </div>
      </header>
      <nav className="filters" aria-label="Period">
        {PERIODS.map((x) => (
          <Link key={x} href={`/duos/${pa.handle}/${pb.handle}?period=${x}`} aria-current={period === x ? "page" : undefined}>
            {t(`period.${x}`)}
          </Link>
        ))}
      </nav>
      {stats.totals.matches === 0 ? (
        <p className="hint">{t("noStats")}</p>
      ) : (
        <>
          <StatTiles totals={stats.totals} mine={stats.mine} />
          <div className="section">{t("sharedMatches")}</div>
          <div className="archive">
            {views.map((v) => (
              <MatchCard key={v.match.id} view={v} meId={pa.id} />
            ))}
          </div>
        </>
      )}
      <BottomNav active="rankings" />
    </main>
  );
}
