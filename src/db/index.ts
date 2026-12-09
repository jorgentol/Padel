import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 10, connect_timeout: 5 });
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reuse one connection pool per server process (and across dev hot reloads).
const globalForDb = globalThis as unknown as { padelDb?: Db };

export function getDb(): Db {
  globalForDb.padelDb ??= createDb();
  return globalForDb.padelDb;
}
