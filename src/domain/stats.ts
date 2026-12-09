// Statistics and rankings (docs/design.md section 8). Pure functions, no I/O.
// Input is one TeamResult per team per confirmed match.

export type Outcome = "win" | "loss" | "draw";

export interface TeamResult {
  matchId: string;
  playedOn: string; // YYYY-MM-DD
  /** The two players, in any order. */
  players: [string, string];
  outcome: Outcome;
  setsFor: number;
  setsAgainst: number;
  gamesFor: number;
  gamesAgainst: number;
  /** The other team's players. */
  opponents: [string, string];
}

export interface Totals {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  lastPlayed: string | null;
}

export const emptyTotals = (): Totals => ({
  matches: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  setsWon: 0,
  setsLost: 0,
  gamesWon: 0,
  gamesLost: 0,
  lastPlayed: null,
});

export function addResult(t: Totals, r: TeamResult): Totals {
  return {
    matches: t.matches + 1,
    wins: t.wins + (r.outcome === "win" ? 1 : 0),
    losses: t.losses + (r.outcome === "loss" ? 1 : 0),
    draws: t.draws + (r.outcome === "draw" ? 1 : 0),
    setsWon: t.setsWon + r.setsFor,
    setsLost: t.setsLost + r.setsAgainst,
    gamesWon: t.gamesWon + r.gamesFor,
    gamesLost: t.gamesLost + r.gamesAgainst,
    lastPlayed: t.lastPlayed === null || r.playedOn > t.lastPlayed ? r.playedOn : t.lastPlayed,
  };
}

/** Win percentage 0..100, draws count as half; null without matches. */
export function winPct(t: Pick<Totals, "matches" | "wins" | "draws">): number | null {
  return t.matches === 0 ? null : Math.round(((t.wins + t.draws / 2) / t.matches) * 1000) / 10;
}

export const gameDiff = (t: Pick<Totals, "gamesWon" | "gamesLost">) => t.gamesWon - t.gamesLost;

/** Unordered pair key, so (a,b) and (b,a) are the same duo. */
export function duoKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Totals per duo: everything a pair scored together. */
export function duoTotals(results: readonly TeamResult[]): Map<string, Totals> {
  const map = new Map<string, Totals>();
  for (const r of results) {
    const key = duoKey(r.players[0], r.players[1]);
    map.set(key, addResult(map.get(key) ?? emptyTotals(), r));
  }
  return map;
}

/**
 * Totals per player = the sum of the totals of every duo the player was in
 * (design: "individual score = sum of all scoring of the duos").
 */
export function playerTotals(results: readonly TeamResult[]): Map<string, Totals> {
  const map = new Map<string, Totals>();
  for (const [key, totals] of duoTotals(results)) {
    for (const id of key.split("|")) {
      map.set(id, sumTotals(map.get(id) ?? emptyTotals(), totals));
    }
  }
  return map;
}

export function sumTotals(a: Totals, b: Totals): Totals {
  return {
    matches: a.matches + b.matches,
    wins: a.wins + b.wins,
    losses: a.losses + b.losses,
    draws: a.draws + b.draws,
    setsWon: a.setsWon + b.setsWon,
    setsLost: a.setsLost + b.setsLost,
    gamesWon: a.gamesWon + b.gamesWon,
    gamesLost: a.gamesLost + b.gamesLost,
    lastPlayed: a.lastPlayed === null || (b.lastPlayed !== null && b.lastPlayed > a.lastPlayed) ? b.lastPlayed : a.lastPlayed,
  };
}

// ---------------------------------------------------------------------------
// Rankings
// ---------------------------------------------------------------------------

export const SORT_KEYS = ["games", "wins", "winpct", "diff", "mmr"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface RankRow<T> {
  item: T;
  totals: Totals;
  /** Current MMR (a duo: the average of both); used by the "mmr" sort. */
  mmr?: number;
}

export interface Ranked<T> extends RankRow<T> {
  /** 1-based; ties share a position (1, 2, 2, 4). */
  position: number;
}

function sortValue(row: RankRow<unknown>, key: SortKey): number {
  const t = row.totals;
  switch (key) {
    case "mmr":
      return row.mmr ?? 0;
    case "games":
      return t.gamesWon;
    case "wins":
      return t.wins;
    case "winpct":
      return winPct(t) ?? -1;
    case "diff":
      return gameDiff(t);
  }
}

/**
 * Rank rows by a key, highest first. Win % needs `minMatches` matches to be
 * ranked at all. Tie-break for ordering only: game difference, then games
 * won; positions are shared when the sort value is equal (as in the old app).
 */
export function rank<T>(rows: readonly RankRow<T>[], key: SortKey, minMatches = 5): Ranked<T>[] {
  const eligible = key === "winpct" ? rows.filter((r) => r.totals.matches >= minMatches) : rows.filter((r) => r.totals.matches > 0);
  const sorted = [...eligible].sort(
    (a, b) =>
      sortValue(b, key) - sortValue(a, key) ||
      gameDiff(b.totals) - gameDiff(a.totals) ||
      b.totals.gamesWon - a.totals.gamesWon,
  );
  const ranked: Ranked<T>[] = [];
  sorted.forEach((row, i) => {
    const prev = ranked[i - 1];
    const tied = prev && sortValue(prev, key) === sortValue(row, key);
    ranked.push({ ...row, position: tied ? prev.position : i + 1 });
  });
  return ranked;
}

// ---------------------------------------------------------------------------
// Player details
// ---------------------------------------------------------------------------

/** Results of one player, newest first. */
export function resultsOf(results: readonly TeamResult[], playerId: string): TeamResult[] {
  return results
    .filter((r) => r.players.includes(playerId))
    .sort((a, b) => (a.playedOn < b.playedOn ? 1 : a.playedOn > b.playedOn ? -1 : 0));
}

/** Last `n` outcomes, newest first. Input must be newest first. */
export function form(mine: readonly TeamResult[], n = 5): Outcome[] {
  return mine.slice(0, n).map((r) => r.outcome);
}

/** Current streak, e.g. { outcome: "win", length: 3 }. Input must be newest first. */
export function streak(mine: readonly TeamResult[]): { outcome: Outcome; length: number } | null {
  if (mine.length === 0) return null;
  const outcome = mine[0].outcome;
  let length = 0;
  for (const r of mine) {
    if (r.outcome !== outcome) break;
    length++;
  }
  return { outcome, length };
}

export interface PartnerRow {
  partnerId: string;
  totals: Totals;
}

/** Totals with each partner, most matches first. */
export function partners(results: readonly TeamResult[], playerId: string): PartnerRow[] {
  const map = new Map<string, Totals>();
  for (const r of results) {
    if (!r.players.includes(playerId)) continue;
    const partner = r.players[0] === playerId ? r.players[1] : r.players[0];
    map.set(partner, addResult(map.get(partner) ?? emptyTotals(), r));
  }
  return [...map].map(([partnerId, totals]) => ({ partnerId, totals })).sort((a, b) => b.totals.matches - a.totals.matches);
}

/** Highest win % with at least `minMatches` matches together (ties: more matches). */
export function bestPartner(rows: readonly PartnerRow[], minMatches = 3): PartnerRow | null {
  const eligible = rows.filter((r) => r.totals.matches >= minMatches);
  eligible.sort((a, b) => (winPct(b.totals) ?? 0) - (winPct(a.totals) ?? 0) || b.totals.matches - a.totals.matches);
  return eligible[0] ?? null;
}

export interface OpponentRow {
  opponentId: string;
  /** Totals from my point of view against this opponent. */
  totals: Totals;
}

/** Totals against each opponent; "toughest" = lowest win % first (min matches). */
export function opponents(results: readonly TeamResult[], playerId: string): OpponentRow[] {
  const map = new Map<string, Totals>();
  for (const r of results) {
    if (!r.players.includes(playerId)) continue;
    for (const opp of r.opponents) map.set(opp, addResult(map.get(opp) ?? emptyTotals(), r));
  }
  return [...map].map(([opponentId, totals]) => ({ opponentId, totals })).sort((a, b) => b.totals.matches - a.totals.matches);
}

export function toughestOpponents(rows: readonly OpponentRow[], minMatches = 3, limit = 3): OpponentRow[] {
  return rows
    .filter((r) => r.totals.matches >= minMatches)
    .sort((a, b) => (winPct(a.totals) ?? 0) - (winPct(b.totals) ?? 0) || b.totals.matches - a.totals.matches)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export const PERIODS = ["all", "year", "30d"] as const;
export type Period = (typeof PERIODS)[number];

/** First date (inclusive) of a period, or null for all time. `today` is YYYY-MM-DD. */
export function periodStart(period: Period, today: string): string | null {
  if (period === "all") return null;
  if (period === "year") return `${today.slice(0, 4)}-01-01`;
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 29);
  return d.toISOString().slice(0, 10);
}
