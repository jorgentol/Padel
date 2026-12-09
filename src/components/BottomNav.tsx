import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { matchesToConfirm } from "@/lib/confirmation";
import { getCurrentUser } from "@/lib/session";

type Tab = "home" | "add" | "matches" | "rankings" | "profile";

/** Mobile-first bottom navigation (design section 10). */
export async function BottomNav({ active }: { active?: Tab }) {
  const [t, me] = await Promise.all([getTranslations("nav"), getCurrentUser()]);
  const pending = me ? (await matchesToConfirm(me.player)).length : 0;
  const items: { tab: Tab; href: string; label: string; icon: string }[] = [
    { tab: "home", href: "/", label: t("home"), icon: "⌂" },
    { tab: "add", href: "/matches/new", label: t("addMatch"), icon: "+" },
    { tab: "matches", href: "/matches", label: t("matches"), icon: "≡" },
    { tab: "rankings", href: "/rankings", label: t("rankings"), icon: "▲" },
    { tab: "profile", href: me ? `/players/${me.player.handle}` : "/settings", label: t("profile"), icon: "☺" },
  ];
  return (
    <nav className="bottomnav" aria-label={t("home")}>
      {items.map((item) => (
        <Link key={item.tab} href={item.href} aria-current={active === item.tab ? "page" : undefined}>
          <span aria-hidden="true">{item.icon}</span>
          {item.label}
          {item.tab === "home" && pending > 0 ? (
            <b className="navbadge" aria-label={t("toConfirm", { count: pending })}>
              {pending}
            </b>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
