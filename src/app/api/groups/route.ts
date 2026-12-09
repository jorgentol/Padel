import { apiError, readJson, withUser } from "@/lib/api";
import { createGroup, myGroups } from "@/lib/groups";

/** GET /api/groups: my groups. */
export function GET() {
  return withUser(async (me) => Response.json({ groups: await myGroups(me.player) }));
}

/** POST /api/groups {name} */
export function POST(request: Request) {
  return withUser(async (me) => {
    const body = (await readJson(request)) as { name?: unknown } | undefined;
    const res = await createGroup(me.player, body?.name);
    if (!res.ok) return apiError(400, res.error, "Use 2 to 60 characters.");
    return Response.json({ slug: res.slug }, { status: 201 });
  });
}
