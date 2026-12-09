import { withUser } from "@/lib/api";
import { listMyGuests } from "@/lib/guests";

export function GET() {
  return withUser(async (me) => Response.json({ guests: await listMyGuests(me.player) }));
}
