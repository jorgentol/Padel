import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { parseBoardParams, RankingBoard } from "@/components/RankingBoard";
import { SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/session";
import { rankings } from "@/lib/stats";

const MIN_MATCHES = 5;

export default async function RankingsPage({ searchParams }: PageProps<"/rankings">) {
  const me = await requireUser();
  const [t, tg, params] = await Promise.all([getTranslations("stats"), getTranslations("groups"), searchParams]);
  const { sort, period, type } = parseBoardParams(params);
  const data = await rankings(sort, period, null, MIN_MATCHES);

  return (
    <main className="wrap wide">
      <SiteHeader />
      <header className="row">
        <h1>{t("rankingsTitle")}</h1>
        <Link href="/groups" className="button">
          {tg("myGroups")}
        </Link>
      </header>
      <RankingBoard data={data} basePath="/rankings" sort={sort} period={period} type={type} meId={me.player.id} minMatches={MIN_MATCHES} />
      <BottomNav active="rankings" />
    </main>
  );
}
