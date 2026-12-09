"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { resolveLinkAction } from "@/app/actions/guests";
import type { IncomingRequest } from "@/lib/guests";

/** Link requests for the signed-in account owner, shown on the home page. */
export function LinkRequests({ requests }: { requests: IncomingRequest[] }) {
  const t = useTranslations("guests");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (requests.length === 0) return null;

  const run = (id: string, action: "accept" | "decline") =>
    startTransition(async () => {
      setError(null);
      const res = await resolveLinkAction(id, action);
      if (!res.ok) setError(t.has(`errors.${res.error}` as "errors.generic") ? t(`errors.${res.error}` as "errors.generic") : t("errors.generic"));
      else router.refresh();
    });

  return (
    <>
      <div className="section">{t("requestsTitle")}</div>
      {requests.map((r) => (
        <div key={r.id} className="card toconfirm">
          <p>{t("request", { requester: r.requesterName, guest: r.guestName, matches: r.matches })}</p>
          <p className="hint">{t("requestHint")}</p>
          <div className="bar">
            <button type="button" className="primary" disabled={pending} onClick={() => run(r.id, "accept")}>
              {t("accept")}
            </button>
            <button type="button" disabled={pending} onClick={() => run(r.id, "decline")}>
              {t("decline")}
            </button>
          </div>
        </div>
      ))}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
