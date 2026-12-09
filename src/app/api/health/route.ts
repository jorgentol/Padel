import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Liveness and database check, used by the Docker HEALTHCHECK and monitoring.
// 200 when the database answers, 503 when it does not.
export async function GET() {
  let db = false;
  try {
    await getDb().execute(sql`select 1`);
    db = true;
  } catch (error) {
    console.error("health: database check failed", error);
  }
  return Response.json({ ok: db, db }, { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
