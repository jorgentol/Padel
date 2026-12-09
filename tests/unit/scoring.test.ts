import { describe, expect, it } from "vitest";
import {
  evaluateMatch,
  FREE_MAX_SETS,
  isUnfinishedSet,
  isUnfinishedTiebreak,
  isValidTiebreak,
  maxSets,
  normalSetWinner,
  setsToWin,
  type MatchFormat,
  type SetScore,
} from "@/domain/scoring";

const s = (team1: number, team2: number, extra: Partial<SetScore> = {}): SetScore => ({ team1, team2, ...extra });
const codes = (format: MatchFormat, sets: SetScore[], endedEarly = false) =>
  evaluateMatch(format, sets, { endedEarly }).errors.map((e) => e.code);

describe("normalSetWinner", () => {
  it.each([
    [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 5], [7, 6],
  ])("%i-%i is a complete set won by team 1, and mirrored by team 2", (a, b) => {
    expect(normalSetWinner(a, b)).toBe(1);
    expect(normalSetWinner(b, a)).toBe(2);
  });

  it.each([
    [6, 5], [6, 6], [8, 6], [7, 3], [5, 3], [7, 7], [0, 0], [5, 5], [7, 0],
  ])("%i-%i is not a complete set", (a, b) => {
    expect(normalSetWinner(a, b)).toBeNull();
  });
});

describe("isValidTiebreak", () => {
  it("accepts first to 7 by 2", () => {
    expect(isValidTiebreak(7, 0, 7)).toBe(true);
    expect(isValidTiebreak(7, 5, 7)).toBe(true);
    expect(isValidTiebreak(10, 8, 7)).toBe(true);
    expect(isValidTiebreak(5, 7, 7)).toBe(true);
  });
  it("rejects scores that are not a finished tiebreak", () => {
    expect(isValidTiebreak(7, 6, 7)).toBe(false);
    expect(isValidTiebreak(6, 4, 7)).toBe(false);
    expect(isValidTiebreak(11, 8, 7)).toBe(false);
    expect(isValidTiebreak(9, 9, 7)).toBe(false);
  });
  it("works for super tiebreaks to 10", () => {
    expect(isValidTiebreak(10, 8, 10)).toBe(true);
    expect(isValidTiebreak(12, 10, 10)).toBe(true);
    expect(isValidTiebreak(10, 9, 10)).toBe(false);
    expect(isValidTiebreak(9, 7, 10)).toBe(false);
  });
});

describe("unfinished helpers", () => {
  it("knows which set scores can occur mid-set", () => {
    expect(isUnfinishedSet(3, 2)).toBe(true);
    expect(isUnfinishedSet(5, 5)).toBe(true);
    expect(isUnfinishedSet(6, 5)).toBe(true);
    expect(isUnfinishedSet(6, 6)).toBe(true);
    expect(isUnfinishedSet(6, 4)).toBe(false);
    expect(isUnfinishedSet(7, 2)).toBe(false);
  });
  it("knows which tiebreak scores can occur mid-tiebreak", () => {
    expect(isUnfinishedTiebreak(8, 9, 10)).toBe(true);
    expect(isUnfinishedTiebreak(11, 10, 10)).toBe(true);
    expect(isUnfinishedTiebreak(10, 7, 10)).toBe(false);
  });
});

describe("formats", () => {
  it("knows sets to win and maximum sets", () => {
    expect([setsToWin("best_of_3"), maxSets("best_of_3")]).toEqual([2, 3]);
    expect([setsToWin("best_of_3_super_tb"), maxSets("best_of_3_super_tb")]).toEqual([2, 3]);
    expect([setsToWin("one_set"), maxSets("one_set")]).toEqual([1, 1]);
    expect([setsToWin("best_of_5"), maxSets("best_of_5")]).toEqual([3, 5]);
    expect([setsToWin("free"), maxSets("free")]).toEqual([1, FREE_MAX_SETS]);
  });
});

describe("evaluateMatch: best_of_3", () => {
  it("scores a straight-sets win", () => {
    const r = evaluateMatch("best_of_3", [s(6, 3), s(6, 4)]);
    expect(r).toEqual({ valid: true, errors: [], winner: 1, setsWon: [2, 0], gamesWon: [12, 7], decided: true });
  });

  it("scores a three-set win for team 2 with a tiebreak set", () => {
    const r = evaluateMatch("best_of_3", [s(7, 6, { tiebreak: { team1: 7, team2: 4 } }), s(3, 6), s(5, 7)]);
    expect(r.valid).toBe(true);
    expect(r.winner).toBe(2);
    expect(r.setsWon).toEqual([1, 2]);
    expect(r.gamesWon).toEqual([15, 19]);
  });

  it("accepts 7-6 without tiebreak points", () => {
    expect(evaluateMatch("best_of_3", [s(7, 6), s(6, 7), s(6, 0)]).valid).toBe(true);
  });

  it("rejects invalid set scores", () => {
    for (const [a, b] of [[6, 5], [8, 6], [7, 3], [5, 3], [6, 6], [7, 7]]) {
      expect(codes("best_of_3", [s(a, b), s(6, 0), s(6, 0)])).toContain("invalid_set_score");
    }
  });

  it("rejects a 0-0 set", () => {
    expect(codes("best_of_3", [s(0, 0), s(6, 0), s(6, 0)])).toContain("empty_set");
  });

  it("rejects negative, fractional and missing numbers", () => {
    expect(codes("best_of_3", [s(-1, 6), s(6, 0)])).toContain("not_a_number");
    expect(codes("best_of_3", [s(6, 2.5), s(6, 0)])).toContain("not_a_number");
    expect(codes("best_of_3", [{ team1: Number.NaN, team2: 6 }, s(6, 0)])).toContain("not_a_number");
  });

  it("rejects a third set after a 2-0 win", () => {
    const r = evaluateMatch("best_of_3", [s(6, 1), s(6, 2), s(6, 3)]);
    expect(r.valid).toBe(false);
    expect(r.errors).toEqual(expect.arrayContaining([{ code: "set_after_match_decided", set: 2 }]));
  });

  it("rejects an unfinished match", () => {
    expect(codes("best_of_3", [s(6, 1)])).toEqual(["match_not_finished"]);
    expect(codes("best_of_3", [s(6, 1), s(1, 6)])).toEqual(["match_not_finished"]);
  });

  it("rejects no sets", () => {
    expect(codes("best_of_3", [])).toEqual(["no_sets"]);
  });

  it("rejects more sets than the format allows", () => {
    expect(codes("one_set", [s(6, 4), s(6, 4)])).toEqual(expect.arrayContaining(["too_many_sets"]));
  });

  it("validates tiebreak points", () => {
    expect(codes("best_of_3", [s(7, 6, { tiebreak: { team1: 10, team2: 8 } }), s(6, 0)])).toEqual([]);
    expect(codes("best_of_3", [s(7, 6, { tiebreak: { team1: 7, team2: 6 } }), s(6, 0)])).toContain("invalid_tiebreak");
    // tiebreak won by the other team than the set
    expect(codes("best_of_3", [s(7, 6, { tiebreak: { team1: 3, team2: 7 } }), s(6, 0)])).toContain("invalid_tiebreak");
    // tiebreak points on a set that had no tiebreak
    expect(codes("best_of_3", [s(6, 4, { tiebreak: { team1: 7, team2: 3 } }), s(6, 0)])).toContain("tiebreak_not_allowed");
    expect(codes("best_of_3", [s(7, 6, { tiebreak: { team1: -7, team2: 3 } }), s(6, 0)])).toContain("not_a_number");
  });

  it("reports the index of the bad set", () => {
    const r = evaluateMatch("best_of_3", [s(6, 0), s(6, 5), s(6, 0)]);
    expect(r.errors).toContainEqual({ code: "invalid_set_score", set: 1 });
  });

  it("does not allow a super tiebreak in this format", () => {
    expect(codes("best_of_3", [s(6, 3), s(3, 6), s(10, 8, { superTiebreak: true })])).toContain(
      "super_tiebreak_not_allowed",
    );
  });
});

describe("evaluateMatch: best_of_3_super_tb", () => {
  it("decides 1-1 with a super tiebreak, counted as one set and 1-0 in games", () => {
    const r = evaluateMatch("best_of_3_super_tb", [s(6, 4), s(3, 6), s(8, 10, { superTiebreak: true })]);
    expect(r).toEqual({ valid: true, errors: [], winner: 2, setsWon: [1, 2], gamesWon: [9, 11], decided: true });
  });

  it("accepts an extended super tiebreak", () => {
    expect(evaluateMatch("best_of_3_super_tb", [s(6, 4), s(3, 6), s(14, 12, { superTiebreak: true })]).winner).toBe(1);
  });

  it("rejects an invalid super tiebreak score", () => {
    expect(codes("best_of_3_super_tb", [s(6, 4), s(3, 6), s(10, 9, { superTiebreak: true })])).toContain(
      "invalid_super_tiebreak",
    );
    expect(codes("best_of_3_super_tb", [s(6, 4), s(3, 6), s(15, 9, { superTiebreak: true })])).toContain(
      "invalid_super_tiebreak",
    );
  });

  it("requires the deciding set to be a super tiebreak", () => {
    expect(codes("best_of_3_super_tb", [s(6, 4), s(3, 6), s(6, 2)])).toContain("super_tiebreak_required");
  });

  it("does not allow a super tiebreak before 1-1", () => {
    expect(codes("best_of_3_super_tb", [s(10, 8, { superTiebreak: true }), s(6, 2), s(6, 2)])).toContain(
      "super_tiebreak_not_allowed",
    );
  });

  it("does not allow tiebreak points on a super tiebreak", () => {
    expect(
      codes("best_of_3_super_tb", [s(6, 4), s(3, 6), s(10, 8, { superTiebreak: true, tiebreak: { team1: 7, team2: 5 } })]),
    ).toContain("tiebreak_not_allowed");
  });

  it("is a normal 2-0 when no deciding set is needed", () => {
    expect(evaluateMatch("best_of_3_super_tb", [s(6, 4), s(6, 4)]).valid).toBe(true);
  });
});

describe("evaluateMatch: one_set and best_of_5", () => {
  it("one set decides the match", () => {
    expect(evaluateMatch("one_set", [s(4, 6)])).toMatchObject({ valid: true, winner: 2, setsWon: [0, 1] });
  });

  it("best of five needs three sets", () => {
    expect(codes("best_of_5", [s(6, 1), s(6, 2)])).toEqual(["match_not_finished"]);
    const r = evaluateMatch("best_of_5", [s(6, 1), s(4, 6), s(6, 2), s(3, 6), s(7, 5)]);
    expect(r).toMatchObject({ valid: true, winner: 1, setsWon: [3, 2], gamesWon: [26, 20] });
  });
});

describe("evaluateMatch: ended early (time)", () => {
  it("allows an incomplete last set and picks the winner on sets", () => {
    const r = evaluateMatch("best_of_3", [s(6, 4), s(3, 2)], { endedEarly: true });
    expect(r).toEqual({ valid: true, errors: [], winner: 1, setsWon: [1, 0], gamesWon: [9, 6], decided: false });
  });

  it("falls back to games when sets are level", () => {
    const r = evaluateMatch("best_of_3", [s(6, 4), s(2, 6), s(1, 3)], { endedEarly: true });
    expect(r).toMatchObject({ valid: true, winner: 2, setsWon: [1, 1], gamesWon: [9, 13] });
  });

  it("is a draw when sets and games are level", () => {
    const r = evaluateMatch("best_of_3", [s(6, 4), s(4, 6), s(2, 2)], { endedEarly: true });
    expect(r).toMatchObject({ valid: true, winner: null, setsWon: [1, 1], gamesWon: [12, 12] });
  });

  it("allows a single incomplete set", () => {
    expect(evaluateMatch("one_set", [s(5, 4)], { endedEarly: true })).toMatchObject({ valid: true, winner: 1 });
    expect(evaluateMatch("best_of_3", [s(6, 6)], { endedEarly: true })).toMatchObject({ valid: true, winner: null });
  });

  it("still allows a complete last set", () => {
    expect(evaluateMatch("best_of_3", [s(6, 4), s(4, 6)], { endedEarly: true })).toMatchObject({
      valid: true,
      winner: null,
      gamesWon: [10, 10],
    });
  });

  it("still validates earlier sets", () => {
    expect(codes("best_of_3", [s(6, 5), s(2, 1)], true)).toContain("invalid_set_score");
  });

  it("rejects impossible incomplete scores", () => {
    expect(codes("best_of_3", [s(6, 4), s(7, 2)], true)).toContain("invalid_set_score");
    expect(codes("best_of_3", [s(6, 4), s(9, 1)], true)).toContain("invalid_set_score");
  });

  it("allows an unfinished super tiebreak and counts it as nothing", () => {
    const r = evaluateMatch("best_of_3_super_tb", [s(6, 4), s(4, 6), s(7, 5, { superTiebreak: true })], { endedEarly: true });
    expect(r).toMatchObject({ valid: true, winner: null, setsWon: [1, 1], gamesWon: [10, 10] });
  });

  it("flags a match that was actually finished", () => {
    expect(codes("best_of_3", [s(6, 4), s(6, 4)], true)).toEqual(["ended_early_but_finished"]);
  });

  it("rejects an empty last set", () => {
    expect(codes("best_of_3", [s(6, 4), s(0, 0)], true)).toContain("empty_set");
  });
});

describe("evaluateMatch: invalid input never has a winner", () => {
  it("returns winner null when invalid", () => {
    expect(evaluateMatch("best_of_3", [s(6, 5), s(6, 0), s(6, 0)]).winner).toBeNull();
  });
});

describe("evaluateMatch: ended early, team 2 ahead", () => {
  it("wins on sets", () => {
    expect(evaluateMatch("best_of_3", [s(4, 6), s(1, 2)], { endedEarly: true })).toMatchObject({ valid: true, winner: 2 });
  });
});

describe("evaluateMatch: free", () => {
  it("allows any game score with a winner, including long sets", () => {
    const r = evaluateMatch("free", [s(10, 12)]);
    expect(r).toMatchObject({ valid: true, winner: 2, setsWon: [0, 1], gamesWon: [10, 12] });
    expect(evaluateMatch("free", [s(3, 1)])).toMatchObject({ valid: true, winner: 1 });
  });

  it("the team with the most sets wins, whatever the number of sets", () => {
    const r = evaluateMatch("free", [s(6, 4), s(3, 6), s(6, 2), s(6, 1)]);
    expect(r).toMatchObject({ valid: true, winner: 1, setsWon: [3, 1] });
    expect(evaluateMatch("free", [s(6, 0), s(6, 0), s(6, 0), s(0, 6), s(0, 6)]).winner).toBe(1);
  });

  it("level on sets: most games wins, else a draw", () => {
    expect(evaluateMatch("free", [s(6, 0), s(4, 6)])).toMatchObject({ valid: true, winner: 1 });
    expect(evaluateMatch("free", [s(6, 4), s(4, 6)])).toMatchObject({ valid: true, winner: null });
    expect(evaluateMatch("free", [s(4, 6), s(6, 0)])).toMatchObject({ valid: true, winner: 1 });
    expect(evaluateMatch("free", [s(6, 5), s(0, 6)])).toMatchObject({ valid: true, winner: 2 });
  });

  it("a level set is only allowed as the last set when ended early", () => {
    expect(codes("free", [s(6, 6)])).toEqual(["tied_set"]);
    expect(codes("free", [s(5, 5), s(6, 2)], true)).toEqual(["tied_set"]);
    expect(evaluateMatch("free", [s(6, 2), s(5, 5)], { endedEarly: true })).toMatchObject({ valid: true, winner: 1, decided: false });
    expect(codes("free", [s(0, 0)])).toEqual(["empty_set"]);
  });

  it("tiebreak points only when won by one game, and they must match", () => {
    expect(evaluateMatch("free", [s(7, 6, { tiebreak: { team1: 12, team2: 10 } })]).valid).toBe(true);
    expect(evaluateMatch("free", [s(11, 10, { tiebreak: { team1: 7, team2: 3 } })]).valid).toBe(true);
    expect(codes("free", [s(6, 2, { tiebreak: { team1: 7, team2: 3 } })])).toEqual(["tiebreak_not_allowed"]);
    expect(codes("free", [s(7, 6, { tiebreak: { team1: 3, team2: 7 } })])).toEqual(["invalid_tiebreak"]);
    expect(codes("free", [s(7, 6, { tiebreak: { team1: 7, team2: 6 } })])).toEqual(["invalid_tiebreak"]);
    expect(codes("free", [s(7, 6, { tiebreak: { team1: 7.5, team2: 3 } })])).toEqual(["not_a_number"]);
  });

  it("no super tiebreak, and at most FREE_MAX_SETS sets", () => {
    expect(codes("free", [s(10, 8, { superTiebreak: true })])).toEqual(["super_tiebreak_not_allowed"]);
    expect(codes("free", Array.from({ length: FREE_MAX_SETS + 1 }, () => s(6, 0)))).toEqual(["too_many_sets"]);
    expect(evaluateMatch("free", [s(6, 6), s(6, 0)]).winner).toBeNull();
  });
});
