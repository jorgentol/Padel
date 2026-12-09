// Applies Drizzle migrations from ./migrations (or MIGRATIONS_DIR).
// Used by the container entrypoint and by `pnpm db:migrate`.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("migrate: DATABASE_URL is not set");
  process.exit(1);
}
const migrationsFolder = process.env.MIGRATIONS_DIR ?? "./src/db/migrations";

const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder });
  console.log(`migrate: database is up to date (${migrationsFolder})`);
} catch (error) {
  console.error("migrate: failed", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
