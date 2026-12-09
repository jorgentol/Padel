import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { SiteHeader } from "@/components/SiteHeader";
import { listFreshMatchesForPlayer } from "@/lib/confirmation";
import { MATCH_STATUSES, type MatchStatus } from "@/lib/matches";
import { requireUser } from "@/lib/session";

export default async function MatchesPage({ searchParams }: PageProps<"/matches">) {
  const me = await requireUser();
  const [t, params] = await Promise.all([getTranslations("match"), searchParams]);
  const raw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = MATCH_STATUSES.includes(raw as MatchStatus) ? (raw as MatchStatus) : undefined;
  const views = await listFreshMatchesForPlayer(me.player.id, { status, limit: 100 });

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("listTitle")}</h1>
      </header>
      <nav className="filters" aria-label={t("listTitle")}>
        <Link href="/matches" aria-current={!status ? "page" : undefined}>
          {t("filterAll")}
        </Link>
        {MATCH_STATUSES.map((s) => (
          <Link key={s} href={`/matches?status=${s}`} aria-current={status === s ? "page" : undefined}>
            {t(`status.${s}`)}
          </Link>
        ))}
      </nav>
      <div className="archive">
        {views.length === 0 ? <p className="hint">{t("none")}</p> : null}
        {views.map((v) => (
          <MatchCard key={v.match.id} view={v} meId={me.player.id} />
        ))}
      </div>
      <Link href="/matches/new" className="button primary">
        {t("new")}
      </Link>
      <BottomNav active="matches" />
    </main>
  );
}
