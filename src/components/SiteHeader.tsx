import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions/auth";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { getCurrentUser } from "@/lib/session";

/** Top bar: brand, and either the language switch (signed out) or the user's menu. */
export async function SiteHeader() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("nav")]);
  return (
    <nav className="topbar" aria-label="Main">
      <Link href="/" className="brand">
        Padel Games
      </Link>
      {user ? (
        <div className="menu">
          {user.isAdmin ? <Link href="/admin">{t("admin")}</Link> : null}
          <Link href="/settings">{t("settings")}</Link>
          <form action={signOut}>
            <button type="submit" className="link">
              {t("signOut")}
            </button>
          </form>
        </div>
      ) : (
        <LanguageSwitcher />
      )}
    </nav>
  );
}
