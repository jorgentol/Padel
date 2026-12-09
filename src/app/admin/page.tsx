import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { MatchCard } from "@/components/MatchCard";
import { SiteHeader } from "@/components/SiteHeader";
import { adminOverview, adminUsers, disputedMatchIds, recentGuestLinks } from "@/lib/admin";
import { getMatchViews } from "@/lib/confirmation";
import { requireUser } from "@/lib/session";

/** Admins only (ADMIN_EMAILS): disputed matches, users and guest merges. */
export default async function AdminPage() {
  const me = await requireUser();
  if (!me.isAdmin) notFound();
  const [t, tm, format, overview, disputed, users, links] = await Promise.all([
    getTranslations("admin"),
    getTranslations("match"),
    getFormatter(),
    adminOverview(),
    disputedMatchIds(),
    adminUsers(),
    recentGuestLinks(),
  ]);
  const views = await getMatchViews(disputed);
  const date = (d: Date) => format.dateTime(d, { dateStyle: "medium" });

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>
      <div className="tiles">
        <div className="tile">
          <b>{overview.users}</b>
          <span>{t("users")}</span>
        </div>
        <div className="tile">
          <b>{overview.guests}</b>
          <span>{t("guests")}</span>
        </div>
        <div className="tile">
          <b>{overview.groups}</b>
          <span>{t("groups")}</span>
        </div>
        {(["confirmed", "pending", "disputed"] as const).map((s) => (
          <div key={s} className="tile">
            <b>{overview.matches[s] ?? 0}</b>
            <span>{tm(`status.${s}`)}</span>
          </div>
        ))}
      </div>

      <div className="section">{t("disputed")}</div>
      <p className="hint">{t("disputedHint")}</p>
      <div className="archive">
        {views.length === 0 ? <p className="hint">{t("noDisputed")}</p> : null}
        {views.map((v) => (
          <MatchCard key={v.match.id} view={v} />
        ))}
      </div>

      <div className="section">{t("userList")}</div>
      <div className="board">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("colUser")}</th>
              <th scope="col">MMR</th>
              <th scope="col">{t("colMatches")}</th>
              <th scope="col">{t("colJoined")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.playerId}>
                <td>
                  <Link href={`/players/${u.handle}`} className="who">
                    {u.displayName}
                  </Link>
                  <br />
                  <small className="hint">
                    {u.email}
                    {u.hideFromRankings ? ` · ${t("hidden")}` : ""}
                  </small>
                </td>
                <td>{u.mmr}</td>
                <td>{u.ratedMatches}</td>
                <td>{date(u.joined)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">{t("links")}</div>
      {links.length === 0 ? (
        <p className="hint">{t("noLinks")}</p>
      ) : (
        <ul className="card members">
          {links.map((l) => (
            <li key={l.id} className="member">
              <span>
                {t("linkLine", { guest: l.guest, target: l.target })} <small>· {t(`linkStatus.${l.status}` as "linkStatus.pending")}</small>
              </span>
              <small>{date(l.resolvedAt ?? l.createdAt)}</small>
            </li>
          ))}
        </ul>
      )}
      <BottomNav />
    </main>
  );
}
