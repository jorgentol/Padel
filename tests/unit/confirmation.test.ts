import { describe, expect, it } from "vitest";
import {
  canProposeEdit,
  canVoid,
  canVote,
  deadlineFrom,
  majority,
  resolveStatus,
  tally,
  type RevisionState,
  type Vote,
} from "@/domain/confirmation";

const created = new Date("2026-12-09T20:00:00Z");
const deadline = deadlineFrom(created, 24);
const before = new Date("2026-12-10T10:00:00Z");
const after = new Date("2026-12-10T20:00:01Z");

function state(votes: Record<string, Vote> = {}, overrides: Partial<RevisionState> = {}): RevisionState {
  return {
    status: "pending",
    voterIds: ["a", "b", "c", "d"],
    proposerId: "a",
    votes: new Map(Object.entries(votes)),
    deadlineAt: deadline,
    ...overrides,
  };
}

describe("majority", () => {
  it("is more than half", () => {
    expect([1, 2, 3, 4].map(majority)).toEqual([1, 2, 2, 3]);
  });
});

describe("deadlineFrom", () => {
  it("adds the hours", () => {
    expect(deadline.toISOString()).toBe("2026-12-10T20:00:00.000Z");
  });
});

describe("tally", () => {
  it("counts the proposer as an approval and lists who is missing", () => {
    expect(tally(state({ b: "approve", c: "object" }))).toEqual({
      voters: 4,
      majority: 3,
      approvals: 2,
      objections: 1,
      waitingFor: ["d"],
    });
  });

  it("ignores votes of people who are not voters", () => {
    expect(tally(state({ x: "approve" })).approvals).toBe(1);
  });

  it("ignores an explicit vote by the proposer", () => {
    expect(tally(state({ a: "object" })).objections).toBe(0);
  });
});

describe("resolveStatus with four registered players", () => {
  it("stays pending before the deadline without majority", () => {
    expect(resolveStatus(state({ b: "approve" }), before)).toBe("pending");
  });

  it("confirms as soon as three approve (proposer + 2)", () => {
    expect(resolveStatus(state({ b: "approve", c: "approve" }), before)).toBe("confirmed");
  });

  it("confirms with majority even with an objection", () => {
    expect(resolveStatus(state({ b: "approve", c: "approve", d: "object" }), before)).toBe("confirmed");
  });

  it("auto-confirms at the deadline when nobody objected", () => {
    expect(resolveStatus(state(), after)).toBe("confirmed");
    expect(resolveStatus(state({ b: "approve" }), deadline)).toBe("confirmed");
  });

  it("an objection blocks auto-confirm and leads to disputed at the deadline", () => {
    expect(resolveStatus(state({ b: "object" }), before)).toBe("pending");
    expect(resolveStatus(state({ b: "object" }), after)).toBe("disputed");
  });

  it("a disputed match is confirmed when a majority approves later", () => {
    expect(resolveStatus(state({ b: "object", c: "approve" }, { status: "disputed" }), after)).toBe("disputed");
    expect(resolveStatus(state({ b: "approve", c: "approve" }, { status: "disputed" }), after)).toBe("confirmed");
  });

  it("keeps confirmed and void as they are", () => {
    expect(resolveStatus(state({ b: "object", c: "object" }, { status: "confirmed" }), after)).toBe("confirmed");
    expect(resolveStatus(state({ b: "approve", c: "approve" }, { status: "void" }), before)).toBe("void");
  });
});

describe("resolveStatus with guests", () => {
  it("two registered players: the other one's approval confirms", () => {
    const s = (v: Record<string, Vote>) => state(v, { voterIds: ["a", "b"] });
    expect(resolveStatus(s({}), before)).toBe("pending");
    expect(resolveStatus(s({ b: "approve" }), before)).toBe("confirmed");
    expect(resolveStatus(s({ b: "object" }), after)).toBe("disputed");
  });

  it("three registered players need two approvals", () => {
    const s = (v: Record<string, Vote>) => state(v, { voterIds: ["a", "b", "c"] });
    expect(resolveStatus(s({ c: "approve" }), before)).toBe("confirmed");
    expect(resolveStatus(s({ c: "object" }), before)).toBe("pending");
  });

  it("a single voter (only the proposer) auto-confirms only after the deadline", () => {
    const s = state({}, { voterIds: ["a"] });
    expect(resolveStatus(s, before)).toBe("pending");
    expect(resolveStatus(s, after)).toBe("confirmed");
  });

  it("the deadline rule applies to whoever is the single voter", () => {
    const s = state({}, { voterIds: ["b"], proposerId: "b" });
    expect(resolveStatus(s, before)).toBe("pending");
  });
});

describe("canVote", () => {
  it("allows other registered players while pending or disputed", () => {
    expect(canVote(state(), "b")).toBeNull();
    expect(canVote(state({}, { status: "disputed" }), "b")).toBeNull();
  });
  it("denies the proposer, non-voters and closed matches", () => {
    expect(canVote(state(), "a")).toBe("is_proposer");
    expect(canVote(state(), "x")).toBe("not_a_voter");
    expect(canVote(state({}, { status: "confirmed" }), "b")).toBe("match_closed");
    expect(canVote(state({}, { status: "void" }), "b")).toBe("match_closed");
  });
});

describe("canProposeEdit", () => {
  it("allows participants unless void", () => {
    expect(canProposeEdit("pending", ["a", "b"], "a")).toBeNull();
    expect(canProposeEdit("confirmed", ["a", "b"], "b")).toBeNull();
    expect(canProposeEdit("disputed", ["a", "b"], "b")).toBeNull();
    expect(canProposeEdit("pending", ["a", "b"], "x")).toBe("not_a_participant");
    expect(canProposeEdit("void", ["a", "b"], "a")).toBe("match_void");
  });
});

describe("canVoid", () => {
  it("lets the creator void pending and disputed matches", () => {
    expect(canVoid("pending", { isCreator: true, isAdmin: false })).toBeNull();
    expect(canVoid("disputed", { isCreator: true, isAdmin: false })).toBeNull();
    expect(canVoid("confirmed", { isCreator: true, isAdmin: false })).toBe("confirmed");
  });
  it("lets admins void anything not void yet", () => {
    expect(canVoid("confirmed", { isCreator: false, isAdmin: true })).toBeNull();
    expect(canVoid("void", { isCreator: false, isAdmin: true })).toBe("already_void");
  });
  it("denies everyone else", () => {
    expect(canVoid("pending", { isCreator: false, isAdmin: false })).toBe("not_allowed");
  });
});
