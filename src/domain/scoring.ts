// Padel scoring rules (docs/design.md section 6), based on the FIP Rules of
// Padel. Only game scores per set are recorded, so deuce variants (advantage,
// golden point, star point) do not matter here. Pure functions, no I/O.

export const MATCH_FORMATS = ["best_of_3", "best_of_3_super_tb", "one_set", "best_of_5", "free"] as const;
export type MatchFormat = (typeof MATCH_FORMATS)[number];
export type Team = 1 | 2;

/** Free format: any number of sets (up to this many), the team with the most sets wins. */
export const FREE_MAX_SETS = 9;

export interface TiebreakPoints {
  team1: number;
  team2: number;
}

export interface SetScore {
  /** Games, or points for a super tiebreak. */
  team1: number;
  team2: number;
  /** Optional tiebreak points of a 7-6 set (or of a set won by one game, format free). */
  tiebreak?: TiebreakPoints | null;
  /** Deciding set played as a match tiebreak to 10 (format best_of_3_super_tb). */
  superTiebreak?: boolean;
}

export type ScoreErrorCode =
  | "no_sets"
  | "not_a_number"
  | "invalid_set_score"
  | "tied_set"
  | "empty_set"
  | "invalid_tiebreak"
  | "tiebreak_not_allowed"
  | "invalid_super_tiebreak"
  | "super_tiebreak_not_allowed"
  | "super_tiebreak_required"
  | "set_after_match_decided"
  | "too_many_sets"
  | "match_not_finished"
  | "ended_early_but_finished";

export interface ScoreError {
  code: ScoreErrorCode;
  /** 0-based index of the set the error is about, when it is about one set. */
  set?: number;
}

export interface MatchResult {
  valid: boolean;
  errors: ScoreError[];
  /** Match winner; null for a draw (only possible when ended early) or invalid input. */
  winner: Team | null;
  setsWon: [number, number];
  gamesWon: [number, number];
  /** True when one team reached the sets needed to win. */
  decided: boolean;
}

export interface EvaluateOptions {
  /** "Ended early (time)": the last set may be incomplete. */
  endedEarly?: boolean;
}

/** Sets needed to win; for the free format, the number of sets to start with. */
export function setsToWin(format: MatchFormat): number {
  switch (format) {
    case "one_set":
    case "free":
      return 1;
    case "best_of_5":
      return 3;
    default:
      return 2;
  }
}

export function maxSets(format: MatchFormat): number {
  if (format === "free") return FREE_MAX_SETS;
  return setsToWin(format) * 2 - 1;
}

const isScore = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 99;

/** First to `target` points, win by 2 (tiebreak to 7, super tiebreak to 10). */
export function isValidTiebreak(a: number, b: number, target: number): boolean {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi < target) return false;
  if (hi === target) return lo <= target - 2;
  return hi - lo === 2;
}

/** Winner of a complete normal set, or null if the score is not a finished set. */
export function normalSetWinner(team1: number, team2: number): Team | null {
  const hi = Math.max(team1, team2);
  const lo = Math.min(team1, team2);
  const complete = (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6));
  if (!complete) return null;
  return team1 > team2 ? 1 : 2;
}

/** A score that can occur while a normal set is still being played. */
export function isUnfinishedSet(team1: number, team2: number): boolean {
  const hi = Math.max(team1, team2);
  const lo = Math.min(team1, team2);
  return hi <= 5 || (hi === 6 && lo >= 5);
}

/** A score that can occur while a tiebreak to `target` is still being played. */
export function isUnfinishedTiebreak(a: number, b: number, target: number): boolean {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return hi < target || hi - lo <= 1;
}

interface SetOutcome {
  winner: Team | null; // null: incomplete (only allowed for the last set when ended early)
  games: [number, number];
  errors: ScoreError[];
}

function evaluateSet(set: SetScore, index: number, opts: { isDeciding: boolean; format: MatchFormat; mayBeIncomplete: boolean }): SetOutcome {
  const errors: ScoreError[] = [];
  const err = (code: ScoreErrorCode) => errors.push({ code, set: index });
  const { team1, team2 } = set;

  if (!isScore(team1) || !isScore(team2)) {
    err("not_a_number");
    return { winner: null, games: [0, 0], errors };
  }

  if (set.superTiebreak) {
    if (opts.format !== "best_of_3_super_tb" || !opts.isDeciding) {
      err("super_tiebreak_not_allowed");
      return { winner: null, games: [0, 0], errors };
    }
    if (set.tiebreak) err("tiebreak_not_allowed");
    if (isValidTiebreak(team1, team2, 10)) {
      const winner: Team = team1 > team2 ? 1 : 2;
      // A super tiebreak counts as one set and as a 1-0 game for the winner.
      return { winner, games: winner === 1 ? [1, 0] : [0, 1], errors };
    }
    if (opts.mayBeIncomplete && isUnfinishedTiebreak(team1, team2, 10)) {
      return { winner: null, games: [0, 0], errors };
    }
    err("invalid_super_tiebreak");
    return { winner: null, games: [0, 0], errors };
  }

  if (opts.format === "best_of_3_super_tb" && opts.isDeciding) {
    err("super_tiebreak_required");
  }

  if (team1 === 0 && team2 === 0) {
    err("empty_set");
    return { winner: null, games: [0, 0], errors };
  }

  if (opts.format === "free") return evaluateFreeSet(set, index, opts.mayBeIncomplete);

  const winner = normalSetWinner(team1, team2);
  const is76 = Math.max(team1, team2) === 7 && Math.min(team1, team2) === 6;

  if (set.tiebreak) {
    const tb = set.tiebreak;
    if (!is76) err("tiebreak_not_allowed");
    else if (!isScore(tb.team1) || !isScore(tb.team2)) err("not_a_number");
    else if (!isValidTiebreak(tb.team1, tb.team2, 7) || (tb.team1 > tb.team2 ? 1 : 2) !== winner) {
      err("invalid_tiebreak");
    }
  }

  if (winner === null) {
    const incompleteOk = opts.mayBeIncomplete && isUnfinishedSet(team1, team2);
    if (!incompleteOk) err("invalid_set_score");
  }
  return { winner, games: [team1, team2], errors };
}

/**
 * A set in the free format: any game score, as long as one team has more games
 * (a long set like 12-10 is fine). A level set is only allowed as the last set
 * of a match that ended early. Tiebreak points are optional when the set was
 * won by one game.
 */
function evaluateFreeSet(set: SetScore, index: number, mayBeIncomplete: boolean): SetOutcome {
  const errors: ScoreError[] = [];
  const { team1, team2 } = set;
  const winner: Team | null = team1 === team2 ? null : team1 > team2 ? 1 : 2;
  if (set.tiebreak) {
    const tb = set.tiebreak;
    if (Math.abs(team1 - team2) !== 1) errors.push({ code: "tiebreak_not_allowed", set: index });
    else if (!isScore(tb.team1) || !isScore(tb.team2)) errors.push({ code: "not_a_number", set: index });
    else if (!isValidTiebreak(tb.team1, tb.team2, 7) || (tb.team1 > tb.team2 ? 1 : 2) !== winner) {
      errors.push({ code: "invalid_tiebreak", set: index });
    }
  }
  if (winner === null && !mayBeIncomplete) errors.push({ code: "tied_set", set: index });
  return { winner, games: [team1, team2], errors };
}

/**
 * Validate a match and compute its result. Always returns totals for what
 * could be read, plus every problem found; `valid` is true only without errors.
 */
export function evaluateMatch(format: MatchFormat, sets: readonly SetScore[], options: EvaluateOptions = {}): MatchResult {
  const endedEarly = options.endedEarly === true;
  const errors: ScoreError[] = [];
  const setsWon: [number, number] = [0, 0];
  const gamesWon: [number, number] = [0, 0];
  const need = setsToWin(format);

  if (sets.length === 0) {
    return { valid: false, errors: [{ code: "no_sets" }], winner: null, setsWon, gamesWon, decided: false };
  }
  if (sets.length > maxSets(format)) errors.push({ code: "too_many_sets" });
  if (format === "free") return evaluateFreeMatch(sets, endedEarly, errors);

  let decidedAt = -1;
  sets.forEach((set, index) => {
    if (decidedAt >= 0) {
      errors.push({ code: "set_after_match_decided", set: index });
      return;
    }
    const isDeciding = setsWon[0] === need - 1 && setsWon[1] === need - 1;
    const isLast = index === sets.length - 1;
    const outcome = evaluateSet(set, index, { isDeciding, format, mayBeIncomplete: endedEarly && isLast });
    errors.push(...outcome.errors);
    gamesWon[0] += outcome.games[0];
    gamesWon[1] += outcome.games[1];
    if (outcome.winner) {
      setsWon[outcome.winner - 1] += 1;
      if (setsWon[outcome.winner - 1] === need) decidedAt = index;
    }
  });

  const decided = decidedAt >= 0;
  if (!decided && !endedEarly) errors.push({ code: "match_not_finished" });
  if (decided && endedEarly) errors.push({ code: "ended_early_but_finished" });

  let winner: Team | null = null;
  if (decided) winner = setsWon[0] > setsWon[1] ? 1 : 2;
  else if (endedEarly) {
    if (setsWon[0] !== setsWon[1]) winner = setsWon[0] > setsWon[1] ? 1 : 2;
    else if (gamesWon[0] !== gamesWon[1]) winner = gamesWon[0] > gamesWon[1] ? 1 : 2;
  }

  const valid = errors.length === 0;
  return { valid, errors, winner: valid ? winner : null, setsWon, gamesWon, decided };
}

/**
 * Free format: every set counts, the team with the most sets wins, then the
 * team with the most games; otherwise it is a draw. The match is decided by
 * the sets entered, so "ended early" only allows a level or unfinished last set.
 */
function evaluateFreeMatch(sets: readonly SetScore[], endedEarly: boolean, errors: ScoreError[]): MatchResult {
  const setsWon: [number, number] = [0, 0];
  const gamesWon: [number, number] = [0, 0];
  sets.forEach((set, index) => {
    const outcome = evaluateSet(set, index, { isDeciding: false, format: "free", mayBeIncomplete: endedEarly && index === sets.length - 1 });
    errors.push(...outcome.errors);
    gamesWon[0] += outcome.games[0];
    gamesWon[1] += outcome.games[1];
    if (outcome.winner) setsWon[outcome.winner - 1] += 1;
  });
  let winner: Team | null = null;
  if (setsWon[0] !== setsWon[1]) winner = setsWon[0] > setsWon[1] ? 1 : 2;
  else if (gamesWon[0] !== gamesWon[1]) winner = gamesWon[0] > gamesWon[1] ? 1 : 2;
  const valid = errors.length === 0;
  return { valid, errors, winner: valid ? winner : null, setsWon, gamesWon, decided: !endedEarly };
}
