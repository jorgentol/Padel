"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { setMatchGroupAction } from "@/app/actions/confirmation";

interface Props {
  matchId: string;
  groupId: string | null;
  /** Groups I can pick, plus the match's current group if I am not in it. */
  groups: { id: string; name: string }[];
}

/** Move an existing match into one of my groups, to another one, or out of its group. */
export function MatchGroupPicker({ matchId, groupId, groups }: Props) {
  const t = useTranslations("match");
  const tc = useTranslations("confirm");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(groupId ?? "");
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        {t("changeGroup")}
      </button>
    );
  }

  const save = () =>
    startTransition(async () => {
      setError(null);
      const res = await setMatchGroupAction(matchId, choice || null);
      if (!res.ok) {
        const key = `errors.${res.error}` as "errors.generic";
        setError(tc.has(key) ? tc(key) : tc("errors.generic"));
      } else {
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <div className="confirm">
      <label className="field">
        <span>{t("group")}</span>
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">{t("noGroup")}</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">{t("changeGroupHint")}</p>
      <div className="bar">
        <button type="button" onClick={() => setOpen(false)}>
          {tc("cancel")}
        </button>
        <button type="button" className="primary" disabled={pending || choice === (groupId ?? "")} onClick={save}>
          {t("saveGroup")}
        </button>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
