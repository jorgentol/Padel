// MMR rating (docs/design.md section 8a). Elo for 2v2 with team averages,
// calibration and a margin-of-victory multiplier. Pure functions, no I/O.

export const START_MMR = 1000;
export const CALIBRATION_MATCHES = 10;
export const K_NORMAL = 32;
export const K_CALIBRATING = 64;

export interface RatedMatchInput {
  matchId: string;
  team1: readonly [string, string];
  team2: readonly [string, string];
  /** Games won per team over the whole match (super tiebreak = 1-0). */
  team1Games: number;
  team2Games: number;
  /** null = draw (ended early, level). */
  winner: 1 | 2 | null;
}

export interface Rating {
  mmr: number;
  rated: number;
}

export interface RatingEvent {
  matchId: string;
  playerId: string;
  mmrBefore: number;
  mmrAfter: number;
  delta: number;
  calibrating: boolean;
}

/** Expected score of a team with rating `own` against `other`. */
export function expectedScore(own: number, other: number): number {
  return 1 / (1 + 10 ** ((other - own) / 400));
}

/** Margin multiplier from the games; 1 for a draw or without games. */
export function marginMultiplier(gamesA: number, gamesB: number, draw: boolean): number {
  const total = gamesA + gamesB;
  if (draw || total === 0) return 1;
  return Math.min(1.5, 0.75 + (1.5 * Math.abs(gamesA - gamesB)) / total);
}

export const isCalibrating = (r: Rating) => r.rated < CALIBRATION_MATCHES;
export const kFactor = (r: Rating) => (isCalibrating(r) ? K_CALIBRATING : K_NORMAL);
export const initialRating = (): Rating => ({ mmr: START_MMR, rated: 0 });

/**
 * Rate one match. Returns the events and updates `ratings` in place
 * (missing players start at START_MMR).
 */
export function rateMatch(ratings: Map<string, Rating>, m: RatedMatchInput): RatingEvent[] {
  const get = (id: string) => {
    let r = ratings.get(id);
    if (!r) {
      r = initialRating();
      ratings.set(id, r);
    }
    return r;
  };
  const avg = (team: readonly [string, string]) => (get(team[0]).mmr + get(team[1]).mmr) / 2;
  const r1 = avg(m.team1);
  const r2 = avg(m.team2);
  const e1 = expectedScore(r1, r2);
  const s1 = m.winner === null ? 0.5 : m.winner === 1 ? 1 : 0;
  const mult = marginMultiplier(m.team1Games, m.team2Games, m.winner === null);

  const before = new Map([...m.team1, ...m.team2].map((id) => [id, { ...get(id) }]));
  const events: RatingEvent[] = [];
  const apply = (team: readonly [string, string], s: number, e: number) => {
    for (const id of team) {
      const r = before.get(id)!;
      const delta = Math.round(kFactor(r) * mult * (s - e));
      const target = get(id);
      target.mmr = r.mmr + delta;
      target.rated = r.rated + 1;
      events.push({ matchId: m.matchId, playerId: id, mmrBefore: r.mmr, mmrAfter: r.mmr + delta, delta, calibrating: isCalibrating(r) });
    }
  };
  apply(m.team1, s1, e1);
  apply(m.team2, 1 - s1, 1 - e1);
  return events;
}

/** Replay matches in play order from scratch. */
export function replay(matches: readonly RatedMatchInput[]): { ratings: Map<string, Rating>; events: RatingEvent[] } {
  const ratings = new Map<string, Rating>();
  const events = matches.flatMap((m) => rateMatch(ratings, m));
  return { ratings, events };
}
