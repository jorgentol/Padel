import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { myGroups } from "@/lib/groups";
import { requireUser } from "@/lib/session";
import { CreateGroupForm } from "./CreateGroupForm";

export default async function GroupsPage() {
  const me = await requireUser();
  const [t, groups] = await Promise.all([getTranslations("groups"), myGroups(me.player)]);
  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>
      <p className="hint">{t("intro")}</p>
      {groups.length === 0 ? (
        <p className="hint">{t("none")}</p>
      ) : (
        <ul className="picklist">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.slug}`} className="card grouprow">
                <strong>{g.name}</strong>
                <small>
                  {t("members", { count: g.members })} · {t(`role.${g.role}`)}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="section">{t("create")}</div>
      <CreateGroupForm />
      <BottomNav active="rankings" />
    </main>
  );
}
