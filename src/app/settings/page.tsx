import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { linkLogin } from "@/app/actions/auth";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { getAuth } from "@/lib/auth";
import { enabledProviders } from "@/lib/providers";
import { requireUser } from "@/lib/session";
import { DeleteAccountForm, ProfileForm } from "./forms";

export default async function SettingsPage() {
  const me = await requireUser();
  const [t, tg, locale, accounts] = await Promise.all([
    getTranslations("settings"),
    getTranslations("guests"),
    getLocale(),
    getAuth().api.listUserAccounts({ headers: await headers() }),
  ]);
  const linked = new Set(accounts.map((a) => a.providerId));
  const providers = enabledProviders();

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>

      <div className="section">{t("profile")}</div>
      <ProfileForm
        initial={{
          displayName: me.player.displayName,
          handle: me.player.handle,
          locale: me.player.locale ?? locale,
          hideFromRankings: me.player.hideFromRankings,
        }}
      />

      {providers.length > 0 ? (
        <>
          <div className="section">{t("logins")}</div>
          <div className="card">
            <p className="hint">{t("loginsHint")}</p>
            <form action={linkLogin} className="stack">
              {providers.map((p) => (
                <div key={p.id} className="row">
                  <span>{p.name}</span>
                  {linked.has(p.id) ? (
                    <span className="tag ok">{t("linked")}</span>
                  ) : (
                    <button type="submit" name="provider" value={p.id}>
                      {t("link")}
                    </button>
                  )}
                </div>
              ))}
            </form>
          </div>
        </>
      ) : null}

      <a href="/guests" className="button">
        {tg("settingsLink")}
      </a>

      <div className="section">{t("danger")}</div>
      <DeleteAccountForm />
      <BottomNav active="profile" />
    </main>
  );
}
