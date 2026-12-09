import { describe, expect, it } from "vitest";
import {
  addResult,
  bestPartner,
  duoKey,
  duoTotals,
  emptyTotals,
  form,
  gameDiff,
  opponents,
  partners,
  periodStart,
  playerTotals,
  rank,
  resultsOf,
  streak,
  sumTotals,
  toughestOpponents,
  winPct,
  type Outcome,
  type TeamResult,
} from "@/domain/stats";

let n = 0;
/** One match: team (a,b) vs (c,d) with the given set and game counts for (a,b). */
function match(
  a: string,
  b: string,
  c: string,
  d: string,
  outcome: Outcome,
  games: [number, number],
  sets: [number, number],
  playedOn = "2026-12-01",
): TeamResult[] {
  const matchId = `m${++n}`;
  const flip: Record<Outcome, Outcome> = { win: "loss", loss: "win", draw: "draw" };
  return [
    { matchId, playedOn, players: [a, b], opponents: [c, d], outcome, setsFor: sets[0], setsAgainst: sets[1], gamesFor: games[0], gamesAgainst: games[1] },
    { matchId, playedOn, players: [c, d], opponents: [a, b], outcome: flip[outcome], setsFor: sets[1], setsAgainst: sets[0], gamesFor: games[1], gamesAgainst: games[0] },
  ];
}

// Rotating partners: Elmer plays with Johan twice and with John once.
const results = [
  ...match("elmer", "johan", "john", "michel", "win", [12, 7], [2, 0], "2026-11-01"),
  ...match("johan", "elmer", "john", "michel", "loss", [10, 13], [1, 2], "2026-11-08"),
  ...match("elmer", "john", "johan", "michel", "draw", [9, 9], [1, 1], "2026-11-15"),
];

describe("totals helpers", () => {
  it("adds results and tracks the last played date", () => {
    const t = addResult(addResult(emptyTotals(), results[0]), results[2]);
    expect(t).toMatchObject({ matches: 2, wins: 1, losses: 1, gamesWon: 22, gamesLost: 20, lastPlayed: "2026-11-08" });
  });

  it("sums totals keeping the latest date", () => {
    const a = { ...emptyTotals(), matches: 1, lastPlayed: "2026-01-02" };
    const b = { ...emptyTotals(), matches: 2, lastPlayed: "2026-01-01" };
    expect(sumTotals(a, b)).toMatchObject({ matches: 3, lastPlayed: "2026-01-02" });
    expect(sumTotals(emptyTotals(), b).lastPlayed).toBe("2026-01-01");
    expect(sumTotals(a, emptyTotals()).lastPlayed).toBe("2026-01-02");
  });

  it("computes win % with draws as half", () => {
    expect(winPct({ matches: 0, wins: 0, draws: 0 })).toBeNull();
    expect(winPct({ matches: 3, wins: 1, draws: 1 })).toBe(50);
    expect(winPct({ matches: 3, wins: 2, draws: 0 })).toBe(66.7);
  });

  it("computes game difference", () => {
    expect(gameDiff({ gamesWon: 9, gamesLost: 12 })).toBe(-3);
  });

  it("makes duo keys order-independent", () => {
    expect(duoKey("b", "a")).toBe(duoKey("a", "b"));
  });
});

describe("duo and player totals", () => {
  it("groups by unordered pair", () => {
    const duos = duoTotals(results);
    expect(duos.get(duoKey("elmer", "johan"))).toMatchObject({ matches: 2, wins: 1, losses: 1, gamesWon: 22, gamesLost: 20 });
    expect(duos.get(duoKey("john", "michel"))).toMatchObject({ matches: 2, wins: 1, losses: 1, gamesWon: 20, gamesLost: 22 });
    expect(duos.get(duoKey("elmer", "john"))).toMatchObject({ matches: 1, draws: 1, gamesWon: 9 });
  });

  it("a player's totals are the sum of their duos", () => {
    const players = playerTotals(results);
    expect(players.get("elmer")).toMatchObject({ matches: 3, wins: 1, losses: 1, draws: 1, gamesWon: 31, gamesLost: 29, setsWon: 4, setsLost: 3 });
    expect(players.get("michel")).toMatchObject({ matches: 3, wins: 1, losses: 1, draws: 1, gamesWon: 29, gamesLost: 31 });
  });
});

describe("rank", () => {
  const rows = [
    { item: "a", totals: { ...emptyTotals(), matches: 5, wins: 3, gamesWon: 40, gamesLost: 30 } },
    { item: "b", totals: { ...emptyTotals(), matches: 5, wins: 3, gamesWon: 40, gamesLost: 35 } },
    { item: "c", totals: { ...emptyTotals(), matches: 2, wins: 2, gamesWon: 24, gamesLost: 5 } },
    { item: "d", totals: { ...emptyTotals(), matches: 6, wins: 1, gamesWon: 50, gamesLost: 60 } },
    { item: "e", totals: emptyTotals() },
  ];

  it("sorts by games won and shares positions on ties", () => {
    const r = rank(rows, "games");
    expect(r.map((x) => [x.item, x.position])).toEqual([["d", 1], ["a", 2], ["b", 2], ["c", 4]]);
  });

  it("sorts by wins, using game difference to order ties", () => {
    expect(rank(rows, "wins").map((x) => [x.item, x.position])).toEqual([["a", 1], ["b", 1], ["c", 3], ["d", 4]]);
  });

  it("requires the minimum matches for win %", () => {
    expect(rank(rows, "winpct").map((x) => x.item)).toEqual(["a", "b", "d"]);
    expect(rank(rows, "winpct", 1).map((x) => x.item)[0]).toBe("c");
  });

  it("sorts by game difference", () => {
    expect(rank(rows, "diff").map((x) => x.item)).toEqual(["c", "a", "b", "d"]);
  });

  it("sorts by MMR when given, treating a missing MMR as 0", () => {
    const withMmr = rows.map((r, i) => (i === 0 ? r : { ...r, mmr: 1000 + i }));
    expect(rank(withMmr, "mmr")[0].mmr).toBe(1003);
    expect(rank(withMmr, "mmr").at(-1)!.mmr).toBeUndefined();
  });

  it("leaves out players without matches", () => {
    expect(rank(rows, "games").some((x) => x.item === "e")).toBe(false);
  });
});

describe("player details", () => {
  const mine = resultsOf(results, "elmer");

  it("lists a player's results newest first", () => {
    expect(mine.map((r) => r.playedOn)).toEqual(["2026-11-15", "2026-11-08", "2026-11-01"]);
  });

  it("gives form and streak", () => {
    expect(form(mine)).toEqual(["draw", "loss", "win"]);
    expect(form(mine, 2)).toEqual(["draw", "loss"]);
    expect(streak(mine)).toEqual({ outcome: "draw", length: 1 });
    expect(streak([])).toBeNull();
    const wins = resultsOf(
      [...match("x", "y", "z", "w", "win", [6, 0], [1, 0], "2026-01-02"), ...match("x", "y", "z", "w", "win", [6, 1], [1, 0], "2026-01-01")],
      "x",
    );
    expect(streak(wins)).toEqual({ outcome: "win", length: 2 });
  });

  it("sorts equal dates stably", () => {
    const same = [...match("p", "q", "r", "s", "win", [6, 0], [1, 0], "2026-02-02"), ...match("p", "q", "r", "s", "loss", [0, 6], [0, 1], "2026-02-02")];
    expect(resultsOf(same, "p").length).toBe(2);
  });

  it("lists partners and picks the best with enough matches", () => {
    const rows = partners(results, "elmer");
    expect(rows.map((r) => [r.partnerId, r.totals.matches])).toEqual([["johan", 2], ["john", 1]]);
    expect(bestPartner(rows)).toBeNull();
    expect(bestPartner(rows, 1)?.partnerId).toBe("johan");
  });

  it("lists opponents and the toughest ones", () => {
    const rows = opponents(results, "elmer");
    expect(rows.find((r) => r.opponentId === "michel")?.totals.matches).toBe(3);
    expect(rows.find((r) => r.opponentId === "johan")?.totals).toMatchObject({ matches: 1, draws: 1 });
    expect(toughestOpponents(rows).map((r) => r.opponentId)).toEqual(["michel"]);
    expect(toughestOpponents(rows, 1).length).toBe(3);
  });
});

describe("periodStart", () => {
  it("returns the first day of the period", () => {
    expect(periodStart("all", "2026-12-09")).toBeNull();
    expect(periodStart("year", "2026-12-09")).toBe("2026-01-01");
    expect(periodStart("30d", "2026-12-09")).toBe("2026-11-10");
    expect(periodStart("30d", "2026-03-01")).toBe("2026-01-31");
  });
});
