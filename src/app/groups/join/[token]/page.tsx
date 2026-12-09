import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { joinGroupAction } from "@/app/actions/groups";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { lookupInvite } from "@/lib/groups";
import { requireUser } from "@/lib/session";

export default async function JoinGroupPage({ params }: PageProps<"/groups/join/[token]">) {
  const me = await requireUser();
  const { token } = await params;
  const [t, invite] = await Promise.all([getTranslations("groups"), lookupInvite(decodeURIComponent(token), me.player)]);

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("joinTitle")}</h1>
      </header>
      {!invite ? (
        <p className="alert">{t("problem.not_found")}</p>
      ) : invite.alreadyMember ? (
        <div className="card stack">
          <p>{t("alreadyMember")}</p>
          <Link href={`/groups/${invite.group.slug}`} className="button primary">
            {t("open")}
          </Link>
        </div>
      ) : invite.problem ? (
        <p className="alert">{t(`problem.${invite.problem}`)}</p>
      ) : (
        <form action={joinGroupAction} className="card stack">
          <p>{t("joinText", { name: invite.group.name, members: t("members", { count: invite.members }) })}</p>
          <input type="hidden" name="token" value={decodeURIComponent(token)} />
          <button type="submit" className="button primary">
            {t("joinButton")}
          </button>
        </form>
      )}
      <BottomNav active="rankings" />
    </main>
  );
}
