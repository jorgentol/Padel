import { sweep } from "@/lib/confirmation";
import { backfillRevisionResults } from "@/lib/stats";

const INTERVAL_MS = 5 * 60_000;

/** Start the auto-approve sweeper (every 5 minutes). Called once from instrumentation. */
export function startSweeper(): void {
  const g = globalThis as unknown as { padelSweeper?: NodeJS.Timeout };
  if (g.padelSweeper || !process.env.DATABASE_URL) return;
  const run = async () => {
    try {
      const changed = await sweep();
      if (changed > 0) console.log(`sweeper: ${changed} match(es) auto-confirmed or disputed`);
    } catch (error) {
      console.error("sweeper: failed", error);
    }
  };
  backfillRevisionResults()
    .then((n) => n > 0 && console.log(`startup: stored results for ${n} older revision(s)`))
    .catch((error) => console.error("startup: result backfill failed", error));
  setTimeout(run, 30_000).unref();
  g.padelSweeper = setInterval(run, INTERVAL_MS);
  g.padelSweeper.unref();
}
