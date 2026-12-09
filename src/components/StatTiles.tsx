import { getTranslations } from "next-intl/server";
import { form, gameDiff, streak, winPct, type TeamResult, type Totals } from "@/domain/stats";

/** Headline numbers, form chips and streak for a player or a duo. */
export async function StatTiles({ totals, mine }: { totals: Totals; mine: readonly TeamResult[] }) {
  const t = await getTranslations("stats");
  const pct = winPct(totals);
  const d = gameDiff(totals);
  const s = streak(mine);
  return (
    <>
      <div className="tiles">
        <div className="tile">
          <b>{totals.matches}</b>
          <span>{t("matches")}</span>
        </div>
        <div className="tile">
          <b>
            {totals.wins}-{totals.losses}
            {totals.draws ? `-${totals.draws}` : ""}
          </b>
          <span>{t("record")}</span>
        </div>
        <div className="tile">
          <b>{pct === null ? "–" : `${Math.round(pct)}%`}</b>
          <span>{t("winPct")}</span>
        </div>
        <div className="tile">
          <b>{totals.gamesWon}</b>
          <span>{t("gamesWon")}</span>
        </div>
        <div className="tile">
          <b>{d > 0 ? `+${d}` : d}</b>
          <span>{t("gameDiff")}</span>
        </div>
        <div className="tile">
          <b>
            {totals.setsWon}-{totals.setsLost}
          </b>
          <span>{t("sets")}</span>
        </div>
      </div>
      {mine.length > 0 ? (
        <div className="formrow">
          <span className="hint">{t("form")}</span>
          {form(mine).map((o, i) => (
            <span key={i} className={`chip ${o}`} title={t(`outcome.${o}`)}>
              {t(`outcomeShort.${o}`)}
            </span>
          ))}
          {s ? <span className="hint">· {t("streak")}: {t("streakValue", { length: s.length, outcome: t(`outcome.${s.outcome}`) })}</span> : null}
        </div>
      ) : null}
    </>
  );
}
