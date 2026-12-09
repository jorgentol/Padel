import Link from "next/link";
import { getTranslations } from "next-intl/server";

type Tab = "home" | "add" | "matches" | "profile";

/** Mobile-first bottom navigation (design section 10). */
export async function BottomNav({ active }: { active?: Tab }) {
  const t = await getTranslations("nav");
  const items: { tab: Tab; href: string; label: string; icon: string }[] = [
    { tab: "home", href: "/", label: t("home"), icon: "⌂" },
    { tab: "add", href: "/matches/new", label: t("addMatch"), icon: "+" },
    { tab: "matches", href: "/matches", label: t("matches"), icon: "≡" },
    { tab: "profile", href: "/settings", label: t("profile"), icon: "☺" },
  ];
  return (
    <nav className="bottomnav" aria-label={t("home")}>
      {items.map((item) => (
        <Link key={item.tab} href={item.href} aria-current={active === item.tab ? "page" : undefined}>
          <span aria-hidden="true">{item.icon}</span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
