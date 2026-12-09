"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { voidAction, voteAction } from "@/app/actions/confirmation";

interface Props {
  matchId: string;
  canVote: boolean;
  myVote: "approve" | "object" | null;
  canEdit: boolean;
  canVoid: boolean;
}

export function VotePanel({ matchId, canVote, myVote, canEdit, canVoid }: Props) {
  const t = useTranslations("confirm");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [objecting, setObjecting] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(t.has(`errors.${res.error}` as "errors.generic") ? t(`errors.${res.error}` as "errors.generic") : t("errors.generic"));
      else {
        setObjecting(false);
        setVoiding(false);
        router.refresh();
      }
    });

  return (
    <div className="stack">
      {canVote && !objecting ? (
        <div className="bar">
          <button
            type="button"
            className="primary"
            aria-pressed={myVote === "approve"}
            disabled={pending}
            onClick={() => run(() => voteAction(matchId, "approve"))}
          >
            {t("approve")}
          </button>
          <button type="button" aria-pressed={myVote === "object"} disabled={pending} onClick={() => setObjecting(true)}>
            {t("object")}
          </button>
        </div>
      ) : null}
      {objecting ? (
        <div className="confirm">
          <label className="field">
            <span>{t("objectComment")}</span>
            <input value={comment} maxLength={280} autoFocus onChange={(e) => setComment(e.target.value)} />
          </label>
          <div className="bar">
            <button type="button" onClick={() => setObjecting(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="danger" disabled={pending} onClick={() => run(() => voteAction(matchId, "object", comment))}>
              {t("sendObjection")}
            </button>
          </div>
        </div>
      ) : null}
      {canEdit ? (
        <a className="button" href={`/matches/${matchId}/edit`}>
          {t("proposeEdit")}
        </a>
      ) : null}
      {canVoid && !voiding ? (
        <button type="button" className="link" onClick={() => setVoiding(true)}>
          {t("void")}
        </button>
      ) : null}
      {voiding ? (
        <div className="confirm">
          <p className="hint">{t("voidConfirm")}</p>
          <div className="bar">
            <button type="button" onClick={() => setVoiding(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="danger" disabled={pending} onClick={() => run(() => voidAction(matchId))}>
              {t("voidYes")}
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
