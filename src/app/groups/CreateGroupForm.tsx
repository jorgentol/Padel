"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { createGroupAction } from "@/app/actions/groups";

export function CreateGroupForm() {
  const t = useTranslations("groups");
  const [state, action, pending] = useActionState(createGroupAction, { error: null });
  return (
    <form action={action} className="card stack">
      <label className="field">
        <span>{t("name")}</span>
        <input name="name" required minLength={2} maxLength={60} autoComplete="off" />
      </label>
      {state.error ? (
        <p className="alert" role="alert">
          {t(`errors.${state.error}` as "errors.invalid_name")}
        </p>
      ) : null}
      <button type="submit" className="button primary" disabled={pending}>
        {t("createButton")}
      </button>
    </form>
  );
}
