"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { deleteAccount, updateProfile, type SettingsState } from "@/app/actions/settings";
import { locales } from "@/i18n/locale";

const initialState: SettingsState = { ok: false, errors: {} };

interface ProfileValues {
  displayName: string;
  handle: string;
  locale: string;
  hideFromRankings: boolean;
}

export function ProfileForm({ initial }: { initial: ProfileValues }) {
  const t = useTranslations("settings");
  const tl = useTranslations("language");
  const [state, action, pending] = useActionState(updateProfile, initialState);

  return (
    <form action={action} className="card" noValidate>
      <label className="field">
        <span>{t("displayName")}</span>
        <input
          name="displayName"
          defaultValue={initial.displayName}
          required
          maxLength={40}
          aria-invalid={!!state.errors.displayName}
          aria-describedby="displayName-hint"
        />
        <small id="displayName-hint" className={state.errors.displayName ? "error" : "hint"}>
          {state.errors.displayName ? t(`errors.${state.errors.displayName}`) : t("displayNameHint")}
        </small>
      </label>

      <label className="field">
        <span>{t("handle")}</span>
        <input
          name="handle"
          defaultValue={initial.handle}
          required
          maxLength={30}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!state.errors.handle}
          aria-describedby="handle-hint"
        />
        <small id="handle-hint" className={state.errors.handle ? "error" : "hint"}>
          {state.errors.handle ? t(`errors.${state.errors.handle}`) : t("handleHint")}
        </small>
      </label>

      <label className="field">
        <span>{t("language")}</span>
        <select name="locale" defaultValue={initial.locale}>
          {locales.map((l) => (
            <option key={l} value={l}>
              {tl(l)}
            </option>
          ))}
        </select>
      </label>

      <label className="check">
        <input type="checkbox" name="hideFromRankings" defaultChecked={initial.hideFromRankings} />
        <span>
          {t("hideFromRankings")}
          <small className="hint">{t("hideFromRankingsHint")}</small>
        </span>
      </label>

      <div className="ebar">
        <button type="submit" className="esave" disabled={pending}>
          {t("save")}
        </button>
      </div>
      <p className="hint" role="status" aria-live="polite">
        {state.ok ? t("saved") : ""}
      </p>
    </form>
  );
}

export function DeleteAccountForm() {
  const t = useTranslations("settings");
  const [state, action, pending] = useActionState(deleteAccount, initialState);
  return (
    <form action={action} className="card">
      <p className="hint">{t("dangerHint")}</p>
      <label className="check">
        <input type="checkbox" name="confirm" aria-invalid={!!state.errors.confirm} />
        <span>{t("dangerConfirm")}</span>
      </label>
      {state.errors.confirm ? (
        <p className="error" role="alert">
          {t("errors.confirm")}
        </p>
      ) : null}
      <div className="ebar">
        <button type="submit" className="danger" disabled={pending}>
          {t("dangerSubmit")}
        </button>
      </div>
    </form>
  );
}
