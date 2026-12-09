import "server-only";
import { getCurrentUser, type CurrentUser } from "@/lib/session";

export function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** Run a JSON API handler for a signed-in user; 401 otherwise. */
export async function withUser(handler: (me: CurrentUser) => Promise<Response>): Promise<Response> {
  const me = await getCurrentUser();
  if (!me) return apiError(401, "unauthorized", "Sign in first.");
  return handler(me);
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
