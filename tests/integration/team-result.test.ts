// Checks that the team_result view (SQL) agrees with the pure domain code:
// totals computed from the view must equal totals computed from the raw scores.
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { evaluateMatch, type SetScore } from "@/domain/scoring";
import { addResult, duoKey, emptyTotals, playerTotals, type Totals } from "@/domain/stats";

const adminUrl = process.env.TEST_DATABASE_URL;
const dbName = `padel_it_${Date.now()}`;

type Team = [string, string];
interface Seed {
  team1: Team;
  team2: Team;
  sets: SetScore[];
  status: "confirmed" | "pending" | "void";
  playedOn: string;
}

describe.skipIf(!adminUrl)("team_result view", () => {
  let admin: postgres.Sql;
  let stats: typeof import("@/lib/stats");
  const ids = Array.from({ length: 6 }, () => randomUUID());
  const [a, b, c, d, e, f] = ids;
  const seeds: Seed[] = [
    { team1: [a, b], team2: [c, d], sets: [{ team1: 6, team2: 3 }, { team1: 6, team2: 4 }], status: "confirmed", playedOn: "2026-11-01" },
    { team1: [c, a], team2: [b, d], sets: [{ team1: 4, team2: 6 }, { team1: 7, team2: 6, tiebreak: { team1: 7, team2: 5 } }, { team1: 3, team2: 6 }], status: "confirmed", playedOn: "2026-11-08" },
    { team1: [e, f], team2: [a, b], sets: [{ team1: 6, team2: 2 }, { team1: 3, team2: 3 }], status: "confirmed", playedOn: "2026-11-15" },
    { team1: [a, d], team2: [e, c], sets: [{ team1: 6, team2: 0 }, { team1: 6, team2: 0 }], status: "pending", playedOn: "2026-11-20" },
    { team1: [a, f], team2: [b, c], sets: [{ team1: 6, team2: 1 }, { team1: 6, team2: 1 }], status: "void", playedOn: "2026-11-21" },
  ];
  const ended = (s: Seed) => s.sets.some((x) => x.team1 < 6 && x.team2 < 6);

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database ${dbName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${dbName}`;
    process.env.DATABASE_URL = url.toString();
    const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
    try {
      await seed(sql);
    } finally {
      await sql.end();
    }
    stats = await import("@/lib/stats");
  });

  async function seed(sql: postgres.Sql) {
    await migrate(drizzle(sql), { migrationsFolder: "./src/db/migrations" });

    for (const [i, id] of ids.entries()) {
      await sql`insert into player (id, display_name, handle) values (${id}, ${`P${i}`}, ${`p${i}-${dbName}`})`;
    }
    for (const s of seeds) {
      const result = evaluateMatch("best_of_3", s.sets, { endedEarly: ended(s) });
      expect(result.valid).toBe(true);
      const [m] = await sql`insert into match (played_on, status, created_by_player_id, ended_early)
        values (${s.playedOn}, ${s.status}, ${s.team1[0]}, ${ended(s)}) returning id`;
      const [r] = await sql`insert into match_revision
        (match_id, revision_no, proposed_by_player_id, deadline_at, ended_early, players, winner, team1_sets, team2_sets, team1_games, team2_games)
        values (${m.id}, 1, ${s.team1[0]}, now(), ${ended(s)}, ${JSON.stringify({ team1: s.team1, team2: s.team2 })}::jsonb,
                ${result.winner}, ${result.setsWon[0]}, ${result.setsWon[1]}, ${result.gamesWon[0]}, ${result.gamesWon[1]}) returning id`;
      await sql`update match set current_revision_id = ${r.id} where id = ${m.id}`;
    }
  }

  afterAll(async () => {
    if (!admin) return;
    if (stats) {
      const { getDb } = await import("@/db");
      await getDb().$client.end();
    }
    await admin.unsafe(`drop database if exists ${dbName} with (force)`);
    await admin.end();
  });

  /** Expected totals straight from the seeds, without SQL. */
  function expected(): { players: Map<string, Totals>; duos: Map<string, Totals> } {
    const players = new Map<string, Totals>();
    const duos = new Map<string, Totals>();
    for (const s of seeds.filter((x) => x.status === "confirmed")) {
      const r = evaluateMatch("best_of_3", s.sets, { endedEarly: ended(s) });
      for (const team of [1, 2] as const) {
        const [mine, theirs] = team === 1 ? [s.team1, s.team2] : [s.team2, s.team1];
        const tr = {
          matchId: "",
          playedOn: s.playedOn,
          players: mine,
          opponents: theirs,
          outcome: r.winner === null ? ("draw" as const) : r.winner === team ? ("win" as const) : ("loss" as const),
          setsFor: r.setsWon[team - 1],
          setsAgainst: r.setsWon[2 - team],
          gamesFor: r.gamesWon[team - 1],
          gamesAgainst: r.gamesWon[2 - team],
        };
        const k = duoKey(...mine);
        duos.set(k, addResult(duos.get(k) ?? emptyTotals(), tr));
        for (const p of mine) players.set(p, addResult(players.get(p) ?? emptyTotals(), tr));
      }
    }
    return { players, duos };
  }

  it("has two rows per confirmed match and skips pending and void", async () => {
    const rows = await stats.loadTeamResults();
    expect(rows).toHaveLength(6);
  });

  it("gives the same player and duo totals as the domain", async () => {
    const rows = await stats.loadTeamResults();
    const want = expected();
    expect(playerTotals(rows)).toEqual(want.players);
    const { duoTotals } = await import("@/domain/stats");
    expect(duoTotals(rows)).toEqual(want.duos);
  });

  it("filters by player", async () => {
    const rows = await stats.loadTeamResults({ playerId: e });
    expect(new Set(rows.map((r) => r.matchId)).size).toBe(1);
    const s = await stats.playerStats(e);
    expect(s.totals).toEqual(expected().players.get(e));
  });

  it("replays confirmed matches into MMR", async () => {
    const { recomputeRatings } = await import("@/lib/mmr");
    const { replay } = await import("@/domain/mmr");
    const res = await recomputeRatings();
    expect(res.matches).toBe(3);
    const confirmed = seeds.filter((x) => x.status === "confirmed");
    const want = replay(
      confirmed.map((s, i) => {
        const r = evaluateMatch("best_of_3", s.sets, { endedEarly: ended(s) });
        return { matchId: String(i), team1: s.team1, team2: s.team2, team1Games: r.gamesWon[0], team2Games: r.gamesWon[1], winner: r.winner };
      }),
    );
    const s = await stats.playerStats(a);
    const people = await stats.playersById(ids);
    for (const id of ids) {
      expect(people.get(id)!.mmr).toBe(want.ratings.get(id)?.mmr ?? 1000);
      expect(people.get(id)!.ratedMatches).toBe(want.ratings.get(id)?.rated ?? 0);
    }
    expect(s.totals.matches).toBe(3);
    // Idempotent.
    await recomputeRatings();
    expect((await stats.playersById([a])).get(a)!.mmr).toBe(want.ratings.get(a)!.mmr);
  });

  it("builds duo stats", async () => {
    const s = await stats.duoStats(b, a);
    expect(s.totals).toEqual(expected().duos.get(duoKey(a, b)));
  });
});
