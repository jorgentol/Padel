"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
import { proposeEditAction } from "@/app/actions/confirmation";
import { createGuestAction, createMatchAction, searchPlayersAction } from "@/app/actions/matches";
import { evaluateMatch, MATCH_FORMATS, maxSets, setsToWin, type MatchFormat, type ScoreError, type SetScore } from "@/domain/scoring";
import type { PlayerSummary } from "@/lib/matches";
import styles from "./MatchForm.module.css";

interface Props {
  meId: string;
  today: string;
  initialDate: string;
  initialFormat: MatchFormat;
  initialSlots: (PlayerSummary | null)[];
  recent: PlayerSummary[];
  /** Guests I created before (guest history). */
  myGuests: PlayerSummary[];
  /** My groups with their members, for group matches (M6). */
  groups?: { id: string; name: string; members: PlayerSummary[] }[];
  initialGroupId?: string | null;
  /** Propose-an-edit mode for an existing match (M3). */
  edit?: { matchId: string; sets: SetScore[]; endedEarly: boolean };
}

interface SetState {
  team1: number;
  team2: number;
  tb1: string;
  tb2: string;
}

const emptySet = (): SetState => ({ team1: 0, team2: 0, tb1: "", tb2: "" });
const toSetState = (s: SetScore): SetState => ({
  team1: s.team1,
  team2: s.team2,
  tb1: s.tiebreak ? String(s.tiebreak.team1) : "",
  tb2: s.tiebreak ? String(s.tiebreak.team2) : "",
});

/** Show tiebreak point fields: a 7-6 set, or in the free format any set of 7+ games won by one game. */
function hasTiebreak(format: MatchFormat, s: { team1: number; team2: number }): boolean {
  const hi = Math.max(s.team1, s.team2);
  const lo = Math.min(s.team1, s.team2);
  return format === "free" ? hi >= 7 && hi - lo === 1 : hi === 7 && lo === 6;
}

function isSuperSet(format: MatchFormat, index: number): boolean {
  return format === "best_of_3_super_tb" && index === 2;
}

export function MatchForm({
  meId,
  today,
  initialDate,
  initialFormat,
  initialSlots,
  recent,
  myGuests,
  groups = [],
  initialGroupId = null,
  edit,
}: Props) {
  const t = useTranslations("match");
  const tc = useTranslations("confirm");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [playedOn, setPlayedOn] = useState(initialDate);
  const [playedAt, setPlayedAt] = useState("");
  const [location, setLocation] = useState("");
  const [groupId, setGroupId] = useState<string | null>(initialGroupId);
  const groupMembersList = groups.find((g) => g.id === groupId)?.members ?? [];
  const [format, setFormat] = useState<MatchFormat>(initialFormat);
  const [endedEarly, setEndedEarly] = useState(edit?.endedEarly ?? false);
  const [note, setNote] = useState("");
  const [slots, setSlots] = useState<(PlayerSummary | null)[]>(initialSlots);
  const [sets, setSets] = useState<SetState[]>(() =>
    edit ? edit.sets.map(toSetState) : Array.from({ length: setsToWin(initialFormat) }, emptySet),
  );
  const [picking, setPicking] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const teamName = (team: 1 | 2) => {
    const names = slots.slice(team === 1 ? 0 : 2, team === 1 ? 2 : 4).map((p) => p?.displayName);
    return names.every(Boolean) ? names.join(" & ") : team === 1 ? t("teamA") : t("teamB");
  };

  const scores: SetScore[] = sets.map((s, i) => {
    const tb = hasTiebreak(format, s) && s.tb1 !== "" && s.tb2 !== "" ? { team1: Number(s.tb1), team2: Number(s.tb2) } : null;
    return { team1: s.team1, team2: s.team2, tiebreak: tb, superTiebreak: isSuperSet(format, i) };
  });
  const result = useMemo(() => evaluateMatch(format, scores, { endedEarly }), [format, scores, endedEarly]);
  const playersOk = slots.every(Boolean) && new Set(slots.map((p) => p?.id)).size === 4;

  function changeFormat(next: MatchFormat) {
    setFormat(next);
    setSets((prev) => {
      const wanted = Math.max(setsToWin(next), Math.min(prev.length, maxSets(next)));
      return Array.from({ length: wanted }, (_, i) => prev[i] ?? emptySet());
    });
  }

  function bump(index: number, team: "team1" | "team2", delta: number) {
    const limit = isSuperSet(format, index) || format === "free" ? 99 : 7;
    setSets((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [team]: Math.min(limit, Math.max(0, s[team] + delta)) } : s)),
    );
  }

  function setTiebreak(index: number, field: "tb1" | "tb2", value: string) {
    const clean = value.replace(/\D/g, "").slice(0, 2);
    setSets((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: clean } : s)));
  }

  function pick(player: PlayerSummary) {
    if (picking === null) return;
    setSlots((prev) => prev.map((p, i) => (i === picking ? player : p?.id === player.id ? null : p)));
    setPicking(null);
  }

  function submit(addAnother: boolean) {
    setSubmitted(true);
    setServerError(null);
    if (!playersOk || !result.valid) return;
    const ids = slots.map((p) => p!.id);
    const input = {
      playedOn,
      playedAt: playedAt || null,
      location: location || null,
      groupId: edit ? undefined : groupId,
      format,
      endedEarly,
      teams: [
        [ids[0], ids[1]],
        [ids[2], ids[3]],
      ],
      sets: scores,
    };
    if (edit) {
      startTransition(async () => {
        const res = await proposeEditAction(edit.matchId, { ...input, note: note || null });
        if (!res.ok) setServerError(res.error);
        else router.push(`/matches/${edit.matchId}`);
      });
      return;
    }
    startTransition(async () => {
      const res = await createMatchAction(input);
      if (!res.ok) {
        setServerError(res.error);
        return;
      }
      if (addAnother) {
        const qs = new URLSearchParams({ date: playedOn, format, players: ids.join(","), saved: res.id, ...(groupId ? { group: groupId } : {}) });
        router.push(`/matches/new?${qs}`);
        setSets(Array.from({ length: setsToWin(format) }, emptySet));
        setEndedEarly(false);
        setSubmitted(false);
      } else {
        router.push(`/matches/${res.id}`);
      }
    });
  }

  const errorText = (e: ScoreError) => t(`errors.${e.code}`, { set: (e.set ?? 0) + 1 });
  const serverErrorText = (code: string) =>
    t.has(`errors.${code}` as "errors.generic")
      ? t(`errors.${code}` as "errors.generic")
      : tc.has(`errors.${code}` as "errors.generic")
        ? tc(`errors.${code}` as "errors.generic")
        : t("errors.generic");
  const showScoreErrors = submitted || sets.some((s) => s.team1 + s.team2 > 0);
  const scoreErrors = result.errors.filter((e) => submitted || e.code !== "match_not_finished");

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      noValidate
    >
      {edit ? (
        <div className="card">
          <p className="hint">{tc("editHint")}</p>
          <label className="field">
            <span>{t("format")}</span>
            <select value={format} onChange={(e) => changeFormat(e.target.value as MatchFormat)}>
              {MATCH_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {t(`formats.${f}`)}
                </option>
              ))}
            </select>
          </label>
          {format === "free" ? <p className="hint">{t("freeHint")}</p> : null}
          <label className="field">
            <span>{tc("note")}</span>
            <input value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
      ) : null}
      <div className="section" hidden={!!edit}>{t("when")}</div>
      <div className="card" hidden={!!edit}>
        <div className="egrid">
          <label>
            {t("date")}
            <input type="date" value={playedOn} max={today} onChange={(e) => setPlayedOn(e.target.value)} required />
          </label>
          <label>
            {t("time")}
            <input type="time" value={playedAt} onChange={(e) => setPlayedAt(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>{t("location")}</span>
          <input value={location} maxLength={80} onChange={(e) => setLocation(e.target.value)} />
        </label>
        {groups.length > 0 ? (
          <label className="field">
            <span>{t("group")}</span>
            <select value={groupId ?? ""} onChange={(e) => setGroupId(e.target.value || null)}>
              <option value="">{t("noGroup")}</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>{t("format")}</span>
          <select value={format} onChange={(e) => changeFormat(e.target.value as MatchFormat)}>
            {MATCH_FORMATS.map((f) => (
              <option key={f} value={f}>
                {t(`formats.${f}`)}
              </option>
            ))}
          </select>
        </label>
        {format === "free" ? <p className="hint">{t("freeHint")}</p> : null}
      </div>

      <div className="section">{t("teams")}</div>
      <div className={styles.teams}>
        {[0, 1].map((team) => (
          <fieldset key={team} className={`team ${styles.team}`}>
            <legend className="tname">{team === 0 ? t("teamA") : t("teamB")}</legend>
            {[0, 1].map((slot) => {
              const index = team * 2 + slot;
              const p = slots[index];
              return p ? (
                <div key={slot} className={styles.slot}>
                  <span className={styles.slotName}>
                    {p.displayName}
                    {p.id === meId ? <small> ({t("you")})</small> : p.userId === null ? <small> ({t("guest")})</small> : null}
                  </span>
                  <button
                    type="button"
                    className={styles.clear}
                    aria-label={t("remove", { name: p.displayName })}
                    onClick={() => setSlots((prev) => prev.map((x, i) => (i === index ? null : x)))}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <button key={slot} type="button" className={styles.pick} onClick={() => setPicking(index)}>
                  + {t("pickPlayer")}
                </button>
              );
            })}
          </fieldset>
        ))}
      </div>
      {submitted && !playersOk ? (
        <p className="error" role="alert">
          {t("errors.players")}
        </p>
      ) : null}

      <div className="section">{t("score")}</div>
      <div className="stack">
        {sets.map((s, i) => {
          const superTb = isSuperSet(format, i);
          const showTiebreak = hasTiebreak(format, s);
          return (
            <div key={i} className={`card ${styles.set}`}>
              <div className={styles.setHead}>
                <strong>{t("set", { n: i + 1 })}</strong>
                {superTb ? <span className="tag">{t("superTiebreak")}</span> : null}
              </div>
              {([1, 2] as const).map((team) => {
                const key = team === 1 ? "team1" : "team2";
                return (
                  <div key={team} className={styles.scoreRow}>
                    <span className={styles.teamLabel}>{teamName(team)}</span>
                    <div className="ctrl">
                      <button
                        type="button"
                        className="minus"
                        disabled={s[key] === 0}
                        aria-label={t("less", { team: teamName(team) })}
                        onClick={() => bump(i, key, -1)}
                      >
                        −
                      </button>
                      <span className="score" aria-live="polite">
                        {s[key]}
                      </span>
                      <button
                        type="button"
                        className="plus"
                        aria-label={t("more", { team: teamName(team) })}
                        onClick={() => bump(i, key, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              {showTiebreak && !superTb ? (
                <div className="egrid">
                  <label>
                    {t("tiebreakPoints")} · {teamName(1)}
                    <input inputMode="numeric" value={s.tb1} onChange={(e) => setTiebreak(i, "tb1", e.target.value)} />
                  </label>
                  <label>
                    {teamName(2)}
                    <input inputMode="numeric" value={s.tb2} onChange={(e) => setTiebreak(i, "tb2", e.target.value)} />
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
        <div className="bar">
          {sets.length < maxSets(format) ? (
            <button type="button" onClick={() => setSets((prev) => [...prev, emptySet()])}>
              {t("addSet")}
            </button>
          ) : null}
          {sets.length > 1 ? (
            <button type="button" onClick={() => setSets((prev) => prev.slice(0, -1))}>
              {t("removeSet")}
            </button>
          ) : null}
        </div>
        <label className="check">
          <input type="checkbox" checked={endedEarly} onChange={(e) => setEndedEarly(e.target.checked)} />
          <span>
            {t("endedEarly")}
            <small className="hint">{t("endedEarlyHint")}</small>
          </span>
        </label>
      </div>

      <div aria-live="polite" className={styles.preview}>
        {result.valid ? (
          <p className={styles.winner}>
            {result.winner ? t("winnerPreview", { team: teamName(result.winner) }) : t("drawPreview")} ·{" "}
            {result.setsWon.join("-")}
          </p>
        ) : showScoreErrors ? (
          <ul className={styles.errors}>
            {scoreErrors.map((e, k) => (
              <li key={k} className="error">
                {errorText(e)}
              </li>
            ))}
          </ul>
        ) : null}
        {serverError ? (
          <p className="error" role="alert">
            {serverErrorText(serverError)}
          </p>
        ) : null}
      </div>

      <div className="stack">
        <button type="submit" className="button primary" disabled={pending}>
          {pending ? t("saving") : edit ? tc("sendEdit") : t("save")}
        </button>
        {edit ? null : (
          <button type="button" className="button" disabled={pending} onClick={() => submit(true)}>
            {t("saveAnother")}
          </button>
        )}
      </div>

      {picking !== null ? (
        <PlayerPicker
          recent={recent}
          groupMembers={groupMembersList.filter((p) => p.id !== meId)}
          myGuests={myGuests}
          exclude={slots.filter((p): p is PlayerSummary => !!p).map((p) => p.id)}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </form>
  );
}

function PlayerPicker({
  recent,
  groupMembers,
  myGuests,
  exclude,
  onPick,
  onClose,
}: {
  recent: PlayerSummary[];
  groupMembers: PlayerSummary[];
  myGuests: PlayerSummary[];
  exclude: string[];
  onPick: (p: PlayerSummary) => void;
  onClose: () => void;
}) {
  const t = useTranslations("match");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlayerSummary[] | null>(null);
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      startTransition(async () => setResults(await searchPlayersAction(q)));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const name = query.trim();
  const shown = name ? results : null;
  const inGroup = shown ? [] : groupMembers.filter((p) => !exclude.includes(p.id));
  const list = (shown ?? recent).filter((p) => !exclude.includes(p.id) && !inGroup.some((g) => g.id === p.id));
  const guestList = shown
    ? []
    : myGuests.filter((p) => !exclude.includes(p.id) && !recent.some((r) => r.id === p.id) && !inGroup.some((g) => g.id === p.id));

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={t("pickPlayer")}>
      <div className={`card ${styles.sheet}`}>
        <div className={styles.setHead}>
          <strong>{t("pickPlayer")}</strong>
          <button type="button" className="link" onClick={onClose}>
            {t("close")}
          </button>
        </div>
        <label className="field">
          <span>{t("search")}</span>
          <input autoFocus value={query} maxLength={40} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {inGroup.length > 0 ? (
          <>
            <div className="section">{t("groupMembers")}</div>
            <ul className={styles.results}>
              {inGroup.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onPick(p)}>
                    {p.displayName} <small>@{p.handle}</small>
                    {p.userId === null ? <small> · {t("guest")}</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <div className="section">{shown ? t("results") : t("recent")}</div>
        <ul className={styles.results}>
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p)}>
                {p.displayName} <small>@{p.handle}</small>
                {p.userId === null ? <small> · {t("guest")}</small> : null}
              </button>
            </li>
          ))}
          {shown && list.length === 0 && !busy ? <li className="hint">{t("noResults")}</li> : null}
        </ul>
        {guestList.length > 0 ? (
          <>
            <div className="section">{t("myGuests")}</div>
            <ul className={styles.results}>
              {guestList.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onPick(p)}>
                    {p.displayName} <small>@{p.handle}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {name ? (
          <>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                startTransition(async () => {
                  const guest = await createGuestAction(name);
                  if (guest) onPick(guest);
                })
              }
            >
              {t("addGuest", { name })}
            </button>
            <p className="hint">{t("guestHint")}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}
