import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { devSignIn, signInWith } from "@/app/actions/auth";
import { SiteHeader } from "@/components/SiteHeader";
import { devLoginEnabled, enabledProviders } from "@/lib/providers";
import { getCurrentUser } from "@/lib/session";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const [t, params] = await Promise.all([getTranslations("login"), searchParams]);
  const providers = enabledProviders();
  const devLogin = devLoginEnabled();

  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>
      {params.error ? (
        <p className="alert" role="alert">
          {t("error")}
        </p>
      ) : null}
      <p>{t("intro")}</p>

      {providers.length > 0 ? (
        <form action={signInWith} className="stack">
          {providers.map((p) => (
            <button key={p.id} type="submit" name="provider" value={p.id} className={`provider provider-${p.id}`}>
              {t("continueWith", { provider: p.name })}
            </button>
          ))}
        </form>
      ) : (
        !devLogin && <p className="hint">{t("noProviders")}</p>
      )}

      {devLogin ? (
        <form action={devSignIn} className="card">
          <strong>{t("devTitle")}</strong>
          <p className="hint">{t("devHint")}</p>
          <label className="field">
            <span>{t("devName")}</span>
            <input name="name" required maxLength={40} autoComplete="off" autoFocus />
          </label>
          <button type="submit">{t("devSubmit")}</button>
        </form>
      ) : null}

      <p className="hint">
        {t("privacy")} <Link href="/privacy">{t("privacyLink")}</Link>
      </p>
    </main>
  );
}
