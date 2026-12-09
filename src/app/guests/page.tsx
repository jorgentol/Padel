import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { listMyGuests } from "@/lib/guests";
import { requireUser } from "@/lib/session";
import { GuestList } from "./GuestList";

export default async function GuestsPage() {
  const me = await requireUser();
  const [t, guests] = await Promise.all([getTranslations("guests"), listMyGuests(me.player)]);
  return (
    <main className="wrap">
      <SiteHeader />
      <header>
        <h1>{t("title")}</h1>
      </header>
      <p className="hint">{t("intro")}</p>
      {guests.length === 0 ? <p className="hint">{t("none")}</p> : <GuestList guests={guests} meId={me.player.id} />}
      <BottomNav active="profile" />
    </main>
  );
}
