import { describe, expect, it } from "vitest";
import {
  CALIBRATION_MATCHES,
  expectedScore,
  isCalibrating,
  kFactor,
  marginMultiplier,
  rateMatch,
  replay,
  START_MMR,
  type Rating,
  type RatedMatchInput,
} from "@/domain/mmr";

const m = (over: Partial<RatedMatchInput> = {}): RatedMatchInput => ({
  matchId: "m1",
  team1: ["a", "b"],
  team2: ["c", "d"],
  team1Games: 12,
  team2Games: 8,
  winner: 1,
  ...over,
});
const settled = (mmr: number): Rating => ({ mmr, rated: CALIBRATION_MATCHES });

describe("expectedScore", () => {
  it("is 0.5 for equal ratings and symmetric", () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
    expect(expectedScore(1200, 1000) + expectedScore(1000, 1200)).toBeCloseTo(1);
    expect(expectedScore(1400, 1000)).toBeCloseTo(0.909, 3);
  });
});

describe("marginMultiplier", () => {
  it.each([
    [14, 12, 0.87],
    [12, 8, 1.05],
    [12, 7, 1.14],
    [12, 1, 1.5],
  ])("%i-%i gives about %f", (a, b, want) => {
    expect(marginMultiplier(a, b, false)).toBeCloseTo(want, 2);
  });
  it("is 1 for a draw or no games", () => {
    expect(marginMultiplier(9, 9, true)).toBe(1);
    expect(marginMultiplier(0, 0, false)).toBe(1);
  });
});

describe("kFactor", () => {
  it("is doubled during calibration", () => {
    expect(kFactor({ mmr: 1000, rated: 0 })).toBe(64);
    expect(kFactor({ mmr: 1000, rated: 9 })).toBe(64);
    expect(isCalibrating({ mmr: 1000, rated: 10 })).toBe(false);
    expect(kFactor({ mmr: 1000, rated: 10 })).toBe(32);
  });
});

describe("rateMatch", () => {
  it("starts new players at 1000 and moves them by 2x during calibration", () => {
    const ratings = new Map<string, Rating>();
    const ev = rateMatch(ratings, m({ team1Games: 12, team2Games: 8 }));
    // K 64 x M 1.05 x 0.5 = 33.6 -> 34
    expect(ev.find((e) => e.playerId === "a")).toMatchObject({ mmrBefore: START_MMR, delta: 34, mmrAfter: 1034, calibrating: true });
    expect(ev.find((e) => e.playerId === "c")).toMatchObject({ delta: -34, mmrAfter: 966 });
    expect(ratings.get("b")).toEqual({ mmr: 1034, rated: 1 });
  });

  it("gives both partners the same change, smaller with a strong partner", () => {
    const weakTeam = new Map([
      ["a", settled(1000)],
      ["b", settled(1000)],
      ["c", settled(1000)],
      ["d", settled(1000)],
    ]);
    const strongPartner = new Map([
      ["a", settled(1000)],
      ["b", settled(1400)],
      ["c", settled(1000)],
      ["d", settled(1000)],
    ]);
    const plain = rateMatch(weakTeam, m()).find((e) => e.playerId === "a")!.delta;
    const ev = rateMatch(strongPartner, m());
    const withStrong = ev.find((e) => e.playerId === "a")!.delta;
    expect(withStrong).toBe(ev.find((e) => e.playerId === "b")!.delta);
    expect(withStrong).toBeLessThan(plain);
  });

  it("rewards an upset more and handles a loss", () => {
    const ratings = new Map([
      ["a", settled(900)],
      ["b", settled(900)],
      ["c", settled(1100)],
      ["d", settled(1100)],
    ]);
    const ev = rateMatch(ratings, m({ winner: 1, team1Games: 12, team2Games: 1 }));
    expect(ev[0].delta).toBe(Math.round(32 * 1.5 * (1 - expectedScore(900, 1100))));
    const loss = rateMatch(new Map(), m({ winner: 2, team1Games: 8, team2Games: 12 }));
    expect(loss[0].delta).toBeLessThan(0);
    expect(loss[2].delta).toBeGreaterThan(0);
  });

  it("moves a draw toward the expected score", () => {
    const ratings = new Map([
      ["a", settled(1200)],
      ["b", settled(1200)],
      ["c", settled(1000)],
      ["d", settled(1000)],
    ]);
    const ev = rateMatch(ratings, m({ winner: null, team1Games: 9, team2Games: 9 }));
    expect(ev[0].delta).toBeLessThan(0);
    expect(ev[2].delta).toBeGreaterThan(0);
  });
});

describe("replay", () => {
  it("rates matches in order and ends calibration after 10", () => {
    const matches = Array.from({ length: 12 }, (_, i) => m({ matchId: `m${i}` }));
    const { ratings, events } = replay(matches);
    expect(events).toHaveLength(48);
    expect(ratings.get("a")!.rated).toBe(12);
    expect(events.filter((e) => e.playerId === "a").map((e) => e.calibrating)).toEqual([...Array(10).fill(true), false, false]);
    expect(ratings.get("a")!.mmr).toBeGreaterThan(START_MMR);
    expect(ratings.get("a")!.mmr + ratings.get("c")!.mmr).toBe(2 * START_MMR);
  });
});
