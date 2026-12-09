import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: { code: "unauthorized", message: "Sign in first." } }, { status: 401 });
  }
  const { player } = user;
  return Response.json({
    id: user.id,
    isAdmin: user.isAdmin,
    player: {
      id: player.id,
      displayName: player.displayName,
      handle: player.handle,
      avatarUrl: player.avatarUrl,
      locale: player.locale,
      hideFromRankings: player.hideFromRankings,
    },
  });
}
