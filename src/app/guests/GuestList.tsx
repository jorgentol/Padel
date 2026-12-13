"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { mergeGuestsAction, requestLinkAction, resolveLinkAction } from "@/app/actions/guests";
import { searchPlayersAction } from "@/app/actions/matches";
import type { GuestRow } from "@/lib/guests";
import type { PlayerSummary } from "@/lib/matches";

function errorKey(t: ReturnType<typeof useTranslations<"guests">>, code: string) {
  return t.has(`errors.${code}` as "errors.generic") ? t(`errors.${code}` as "errors.generic") : t("errors.generic");
}

export function GuestList({ guests, meId }: { guests: GuestRow[]; meId: string }) {
  const t = useTranslations("guests");
  const router = useRouter();
  const [linking, setLinking] = useState<string | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const q = query.trim();
    if (!linking || !q) return;
    const timer = setTimeout(() => startTransition(async () => setResults(await searchPlayersAction(q))), 200);
    return () => clearTimeout(timer);
  }, [query, linking]);

  const accounts = query.trim() ? results.filter((p) => p.userId !== null && p.id !== meId) : [];

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(errorKey(t, res.error));
      else {
        setLinking(null);
        setMerging(null);
        setQuery("");
        router.refresh();
      }
    });

  return (
    <ul className="archive guests">
      {guests.map((g) => (
        <li key={g.id} className="past">
          <div className="head">
            <div className="date">
              {g.displayName} <span>@{g.handle}</span>
            </div>
            <span className="status">{t("matches", { count: g.matches })}</span>
          </div>
          {g.pending ? (
            <div className="ask">
              <span>{t("pending", { name: g.pending.targetName, handle: g.pending.targetHandle })}</span>
              <button type="button" disabled={pending} onClick={() => run(() => resolveLinkAction(g.pending!.requestId, "cancel"))}>
                {t("cancel")}
              </button>
            </div>
          ) : linking === g.id ? (
            <div className="editform">
              <label className="field">
                <span>{t("searchAccount")}</span>
                <input autoFocus value={query} maxLength={40} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <ul className="picklist">
                {accounts.map((p) => (
                  <li key={p.id}>
                    <button type="button" disabled={pending} onClick={() => run(() => requestLinkAction(g.id, p.id))}>
                      {p.displayName} <small>@{p.handle}</small>
                    </button>
                  </li>
                ))}
                {query.trim() && accounts.length === 0 && !pending ? <li className="hint">{t("noAccounts")}</li> : null}
              </ul>
            </div>
          ) : merging === g.id ? (
            <div className="editform">
              <span className="hint">{t("mergePick", { name: g.displayName })}</span>
              <ul className="picklist">
                {guests
                  .filter((o) => o.id !== g.id)
                  .map((o) => (
                    <li key={o.id}>
                      <button type="button" disabled={pending} onClick={() => run(() => mergeGuestsAction(g.id, o.id))}>
                        {o.displayName} <small>@{o.handle}</small>
                      </button>
                    </li>
                  ))}
              </ul>
              <div className="ebar">
                <button type="button" onClick={() => setMerging(null)}>
                  {t("mergeCancel")}
                </button>
              </div>
            </div>
          ) : (
            <div className="ebar">
              <button
                type="button"
                onClick={() => {
                  setLinking(g.id);
                  setMerging(null);
                  setQuery("");
                  setResults([]);
                }}
              >
                {t("link")}
              </button>
              {guests.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setMerging(g.id);
                    setLinking(null);
                    setError(null);
                  }}
                >
                  {t("merge")}
                </button>
              ) : null}
            </div>
          )}
        </li>
      ))}
      {error ? (
        <li className="error" role="alert">
          {error}
        </li>
      ) : null}
    </ul>
  );
}
