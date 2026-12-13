import { describe, expect, it } from "vitest";
import { canMergeGuests, canRequestLink, canResolve, playsTogether, replacePlayer, statusAfter, type Teams } from "@/domain/guests";

const teams: Teams = { team1: ["me", "g"], team2: ["x", "y"] };

describe("replacePlayer", () => {
  it("swaps the guest for the account everywhere", () => {
    expect(replacePlayer(teams, "g", "acc")).toEqual({ team1: ["me", "acc"], team2: ["x", "y"] });
    expect(replacePlayer({ team1: ["a", "b"], team2: ["g", "c"] }, "g", "acc")).toEqual({ team1: ["a", "b"], team2: ["acc", "c"] });
  });
  it("leaves other lineups alone", () => {
    expect(replacePlayer(teams, "zz", "acc")).toEqual(teams);
  });
});

describe("playsTogether", () => {
  it("detects both players in one match", () => {
    expect(playsTogether(teams, "g", "y")).toBe(true);
    expect(playsTogether(teams, "g", "acc")).toBe(false);
  });
});

describe("canRequestLink", () => {
  const guest = { id: "g", userId: null, createdByPlayerId: "me", mergedIntoPlayerId: null };
  const target = { id: "acc", userId: "u1", deletedAt: null };
  it("allows the creator to link their guest to a registered player", () => {
    expect(canRequestLink("me", guest, target)).toBeNull();
  });
  it("refuses other cases", () => {
    expect(canRequestLink("other", guest, target)).toBe("not_your_guest");
    expect(canRequestLink("me", { ...guest, userId: "u2" }, target)).toBe("not_a_guest");
    expect(canRequestLink("me", { ...guest, mergedIntoPlayerId: "acc" }, target)).toBe("already_linked");
    expect(canRequestLink("me", guest, { ...target, userId: null })).toBe("target_not_registered");
    expect(canRequestLink("me", guest, { ...target, deletedAt: new Date() })).toBe("target_not_registered");
    expect(canRequestLink("me", guest, { ...target, id: "me" })).toBe("self");
  });
});

describe("canResolve", () => {
  const req = { status: "pending" as const, targetPlayerId: "acc", requestedByPlayerId: "me" };
  it("lets the account owner accept or decline", () => {
    expect(canResolve(req, "acc", "accept")).toBeNull();
    expect(canResolve(req, "acc", "decline")).toBeNull();
    expect(canResolve(req, "me", "accept")).toBe("not_allowed");
  });
  it("lets the requester cancel", () => {
    expect(canResolve(req, "me", "cancel")).toBeNull();
    expect(canResolve(req, "acc", "cancel")).toBe("not_allowed");
  });
  it("only works while pending", () => {
    expect(canResolve({ ...req, status: "accepted" }, "acc", "decline")).toBe("not_pending");
  });
});

describe("statusAfter", () => {
  it("maps actions to statuses", () => {
    expect([statusAfter("accept"), statusAfter("decline"), statusAfter("cancel")]).toEqual(["accepted", "declined", "cancelled"]);
  });
});

describe("canMergeGuests", () => {
  const a = { id: "a", userId: null, createdByPlayerId: "me", mergedIntoPlayerId: null };
  const b = { id: "b", userId: null, createdByPlayerId: "me", mergedIntoPlayerId: null };
  it("lets the creator merge two of their guests", () => {
    expect(canMergeGuests("me", a, b)).toBeNull();
  });
  it("refuses other cases", () => {
    expect(canMergeGuests("me", a, a)).toBe("same_guest");
    expect(canMergeGuests("other", a, b)).toBe("not_your_guest");
    expect(canMergeGuests("me", a, { ...b, createdByPlayerId: "other" })).toBe("not_your_guest");
    expect(canMergeGuests("me", { ...a, userId: "u1" }, b)).toBe("not_a_guest");
    expect(canMergeGuests("me", a, { ...b, userId: "u1" })).toBe("not_a_guest");
    expect(canMergeGuests("me", { ...a, mergedIntoPlayerId: "x" }, b)).toBe("already_linked");
    expect(canMergeGuests("me", a, { ...b, mergedIntoPlayerId: "x" })).toBe("already_linked");
  });
});
