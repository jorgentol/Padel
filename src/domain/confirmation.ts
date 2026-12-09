// Confirmation flow (docs/design.md section 7). Pure functions, no I/O.
//
// Voters are the registered players of a match (guests can't vote). The
// proposer of a revision counts as an approval. A majority (more than half
// of the voters) confirms. Without objections a revision auto-confirms at
// its deadline; with objections and no majority it becomes disputed.

export type MatchStatus = "pending" | "confirmed" | "disputed" | "void";
export type Vote = "approve" | "object";

export interface RevisionState {
  status: MatchStatus;
  /** Registered players in the match (guests excluded). */
  voterIds: readonly string[];
  proposerId: string;
  /** Explicit votes on the current revision, by player id. */
  votes: ReadonlyMap<string, Vote>;
  deadlineAt: Date;
}

export interface Tally {
  voters: number;
  majority: number;
  approvals: number;
  objections: number;
  /** Voters who have not voted yet (the proposer counts as voted). */
  waitingFor: string[];
}

export function majority(voters: number): number {
  return Math.floor(voters / 2) + 1;
}

export function tally(state: RevisionState): Tally {
  const voters = new Set(state.voterIds);
  let approvals = 0;
  let objections = 0;
  const waitingFor: string[] = [];
  for (const id of voters) {
    const vote = id === state.proposerId ? "approve" : state.votes.get(id);
    if (vote === "approve") approvals++;
    else if (vote === "object") objections++;
    else waitingFor.push(id);
  }
  return { voters: voters.size, majority: majority(voters.size), approvals, objections, waitingFor };
}

/**
 * The status a match should have now. Void and confirmed are final for a
 * revision; pending and disputed are re-evaluated from the votes and deadline.
 */
export function resolveStatus(state: RevisionState, now: Date): MatchStatus {
  if (state.status === "void" || state.status === "confirmed") return state.status;
  const t = tally(state);
  // With a single voter the proposer's own approval is not enough: wait for the deadline.
  const majorityReached = t.approvals >= t.majority && (t.voters > 1 || t.approvals > 1);
  if (majorityReached) return "confirmed";
  if (now.getTime() >= state.deadlineAt.getTime()) {
    return t.objections === 0 ? "confirmed" : "disputed";
  }
  return state.status === "disputed" ? "disputed" : "pending";
}

export type VoteDenied = "not_a_voter" | "is_proposer" | "match_closed";

/** Whether `playerId` may vote on the current revision. */
export function canVote(state: RevisionState, playerId: string): VoteDenied | null {
  if (state.status === "confirmed" || state.status === "void") return "match_closed";
  if (!state.voterIds.includes(playerId)) return "not_a_voter";
  if (playerId === state.proposerId) return "is_proposer";
  return null;
}

export type EditDenied = "not_a_participant" | "match_void";

/** Any participant (registered) may propose a new revision unless the match is void. */
export function canProposeEdit(status: MatchStatus, participantIds: readonly string[], playerId: string): EditDenied | null {
  if (status === "void") return "match_void";
  if (!participantIds.includes(playerId)) return "not_a_participant";
  return null;
}

export type VoidDenied = "not_allowed" | "already_void" | "confirmed";

/** The creator may void a pending or disputed match; an admin may void any match. */
export function canVoid(status: MatchStatus, opts: { isCreator: boolean; isAdmin: boolean }): VoidDenied | null {
  if (status === "void") return "already_void";
  if (opts.isAdmin) return null;
  if (!opts.isCreator) return "not_allowed";
  if (status === "confirmed") return "confirmed";
  return null;
}

/** Deadline for a new revision. */
export function deadlineFrom(created: Date, hours: number): Date {
  return new Date(created.getTime() + hours * 3_600_000);
}
