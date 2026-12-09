"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { createInviteAction, removeMemberAction, revokeInviteAction, setRoleAction } from "@/app/actions/groups";
import { canRemove, canSetRole, type GroupRole } from "@/domain/groups";

interface Member {
  id: string;
  displayName: string;
  handle: string;
  role: GroupRole;
  guest: boolean;
  mmr: number;
}

export function MemberList({
  groupId,
  meId,
  myRole,
  ownerCount,
  members,
}: {
  groupId: string;
  meId: string;
  myRole: GroupRole;
  ownerCount: number;
  members: Member[];
}) {
  const t = useTranslations("groups");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<string | null>, after?: () => void) =>
    start(async () => {
      const e = await fn();
      setError(e);
      if (!e) {
        if (after) after();
        else router.refresh();
      }
    });

  return (
    <>
      {error ? (
        <p className="alert" role="alert">
          {t(`errors.${error}` as "errors.not_allowed")}
        </p>
      ) : null}
      <ul className="card members">
        {members.map((m) => {
          const removable = canRemove({ id: meId, role: myRole }, m, ownerCount) === null;
          const roleChoices = (["owner", "admin", "member"] as const).filter(
            (r) => r !== m.role && !m.guest && canSetRole(myRole, m, r, ownerCount) === null,
          );
          return (
            <li key={m.id} className="member">
              <span>
                {m.guest && m.id !== meId ? <b>{m.displayName}</b> : <Link href={`/players/${m.handle}`}>{m.displayName}</Link>}{" "}
                <small>
                  {m.guest ? t("guest") : t(`role.${m.role}`)} · {m.mmr} MMR
                </small>
              </span>
              <span className="actions">
                {roleChoices.map((r) => (
                  <button key={r} type="button" className="link" disabled={pending} onClick={() => run(() => setRoleAction(groupId, m.id, r))}>
                    {t(r === "owner" ? "makeOwner" : r === "admin" ? "makeAdmin" : "makeMember")}
                  </button>
                ))}
                {removable && m.id === meId ? (
                  <button
                    type="button"
                    className="link danger"
                    disabled={pending}
                    onClick={() => window.confirm(t("confirmLeave")) && run(() => removeMemberAction(groupId, m.id), () => router.push("/groups"))}
                  >
                    {t("leave")}
                  </button>
                ) : removable ? (
                  <button type="button" className="link danger" disabled={pending} onClick={() => run(() => removeMemberAction(groupId, m.id))}>
                    {t("remove")}
                  </button>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface Invite {
  id: string;
  token: string;
  uses: number;
  maxUses: number | null;
  expiresAt: string | null;
}

export function InviteBox({ groupId, invites }: { groupId: string; invites: Invite[] }) {
  const t = useTranslations("groups");
  const format = useFormatter();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [days, setDays] = useState<string>("7");
  const [maxUses, setMaxUses] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = (token: string) => `${window.location.origin}/groups/join/${token}`;

  const create = () =>
    start(async () => {
      const res = await createInviteAction(groupId, {
        days: days === "none" ? null : Number(days),
        maxUses: maxUses ? Number(maxUses) : null,
      });
      if (!res.ok) setError(res.error);
      else {
        setError(null);
        router.refresh();
      }
    });

  const copy = async (token: string) => {
    await navigator.clipboard?.writeText(url(token));
    setCopied(token);
  };

  return (
    <div className="card stack">
      <p className="hint">{t("inviteHint")}</p>
      <div className="egrid">
        <label>
          {t("valid")}
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            {[1, 7, 30].map((d) => (
              <option key={d} value={d}>
                {t("days", { count: d })}
              </option>
            ))}
            <option value="none">{t("forever")}</option>
          </select>
        </label>
        <label>
          {t("maxUses")}
          <input type="number" min={1} max={500} inputMode="numeric" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
        </label>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {t(`errors.${error}` as "errors.not_allowed")}
        </p>
      ) : null}
      <button type="button" className="button" disabled={pending} onClick={create}>
        {t("createInvite")}
      </button>
      {invites.length > 0 ? (
        <>
          <div className="section">{t("activeInvites")}</div>
          <ul className="invites">
            {invites.map((i) => (
              <li key={i.id}>
                <code>/groups/join/{i.token}</code>
                <small>
                  {i.maxUses ? t("usesOf", { uses: i.uses, max: i.maxUses }) : t("uses", { uses: i.uses })}
                  {i.expiresAt ? ` · ${t("expires", { date: format.dateTime(new Date(i.expiresAt), { dateStyle: "medium" }) })}` : ""}
                </small>
                <span className="actions">
                  <button type="button" className="link" onClick={() => copy(i.token)}>
                    {copied === i.token ? t("copied") : t("copy")}
                  </button>
                  <button
                    type="button"
                    className="link danger"
                    disabled={pending}
                    onClick={() => start(async () => void (await revokeInviteAction(i.id), router.refresh()))}
                  >
                    {t("revoke")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
