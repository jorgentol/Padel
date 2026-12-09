import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { canProposeEdit } from "@/domain/confirmation";
import { getFreshMatchView, loadConfirmation } from "@/lib/confirmation";
import { recentPlayers, todayIn } from "@/lib/matches";
import { requireUser } from "@/lib/session";
import { MatchForm } from "../../new/MatchForm";

export default async function EditMatchPage({ params }: PageProps<"/matches/[id]/edit">) {
  const me = await requireUser();
  const { id } = await params;
  const view = await getFreshMatchView(id);
  if (!view) notFound();
  const { voterIds } = await loadConfirmation(view);
  if (canProposeEdit(view.match.status, voterIds, me.player.id)) redirect(`/matches/${id}`);

  const [t, recent] = await Promise.all([getTranslations("confirm"), recentPlayers(me.player, 8)]);
  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("editTitle")}</h1>
      </header>
      <MatchForm
        meId={me.player.id}
        today={todayIn()}
        initialDate={view.match.playedOn}
        initialFormat={view.match.format}
        initialSlots={[...view.teams[0], ...view.teams[1]]}
        recent={recent}
        edit={{ matchId: id, sets: view.sets, endedEarly: view.revision.endedEarly }}
      />
      <BottomNav />
    </main>
  );
}
