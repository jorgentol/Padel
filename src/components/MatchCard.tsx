import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { MatchView } from "@/lib/matches";

/** One match in a list: date, status, teams, set scores. Styled like the old app's session cards. */
export async function MatchCard({ view, meId, highlight }: { view: MatchView; meId?: string; highlight?: boolean }) {
  const [t, tp, format] = await Promise.all([getTranslations("match"), getTranslations("player"), getFormatter()]);
  const { match, teams, sets, result } = view;
  const name = (p: MatchView["teams"][number][number]) => (p.deletedAt ? tp("deleted") : p.displayName);
  const myTeam = meId ? (teams[0].some((p) => p.id === meId) ? 1 : teams[1].some((p) => p.id === meId) ? 2 : null) : null;
  const outcome = !result.valid ? null : result.winner === null ? "draw" : myTeam ? (result.winner === myTeam ? "won" : "lost") : null;

  return (
    <Link href={`/matches/${match.id}`} className={`past matchcard${outcome ? ` ${outcome}` : ""}${highlight ? " toconfirm" : ""}`}>
      <div className="head">
        <div className="date">
          {format.dateTime(new Date(`${match.playedOn}T12:00:00`), { weekday: "short", day: "numeric", month: "short" })}
          {match.location ? <span>{match.location}</span> : null}
        </div>
        <span className={`status status-${match.status}`}>{t(`status.${match.status}`)}</span>
      </div>
      {[0, 1].map((i) => (
        <div key={i} className={`row teamline${result.winner === i + 1 ? " winnerline" : ""}`}>
          <span className="names">{teams[i].map(name).join(" & ")}</span>
          <span className="sets">
            {sets.map((s, k) => (
              <b key={k}>{i === 0 ? s.team1 : s.team2}</b>
            ))}
          </span>
        </div>
      ))}
      {match.endedEarly ? <span className="badge">{t("timeBadge")}</span> : null}
    </Link>
  );
}
