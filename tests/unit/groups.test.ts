import { describe, expect, it } from "vitest";
import {
  canChangeMatchGroup,
  canManage,
  canRemove,
  canSetRole,
  groupMatchCheck,
  groupSlugCandidates,
  inviteExpiry,
  inviteProblem,
} from "@/domain/groups";

describe("group slugs", () => {
  it("are like handles, with a fallback", () => {
    const g = groupSlugCandidates("Padel Vrijdag");
    expect(g.next().value).toBe("padel-vrijdag");
    expect(g.next().value).toBe("padel-vrijdag-2");
    expect(groupSlugCandidates("!").next().value).toBe("group");
    expect(groupSlugCandidates("join").next().value).toBe("group");
  });
});

describe("roles", () => {
  it("owners and admins manage", () => {
    expect(canManage("owner")).toBe(true);
    expect(canManage("admin")).toBe(true);
    expect(canManage("member")).toBe(false);
    expect(canManage(null)).toBe(false);
  });

  it("decides who may remove whom", () => {
    const owner = { id: "o", role: "owner" as const };
    const admin = { id: "a", role: "admin" as const };
    const member = { id: "m", role: "member" as const };
    expect(canRemove(member, member, 1)).toBeNull(); // leave
    expect(canRemove(owner, owner, 1)).toBe("last_owner");
    expect(canRemove(owner, owner, 2)).toBeNull();
    expect(canRemove(owner, admin, 1)).toBeNull();
    expect(canRemove(admin, member, 1)).toBeNull();
    expect(canRemove(admin, { id: "a2", role: "admin" }, 1)).toBe("not_allowed");
    expect(canRemove(member, { id: "m2", role: "member" }, 1)).toBe("not_allowed");
    expect(canRemove({ id: "x", role: null }, member, 1)).toBe("not_allowed");
  });

  it("lets only owners change roles, keeping one owner", () => {
    expect(canSetRole("admin", { role: "member" }, "admin", 1)).toBe("not_allowed");
    expect(canSetRole("owner", { role: "member" }, "admin", 1)).toBeNull();
    expect(canSetRole("owner", { role: "owner" }, "member", 1)).toBe("last_owner");
    expect(canSetRole("owner", { role: "owner" }, "admin", 2)).toBeNull();
    expect(canSetRole("owner", { role: "owner" }, "owner", 1)).toBeNull();
  });
});

describe("invites", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const base = { expiresAt: null, maxUses: null, uses: 0, revokedAt: null };
  it("checks revoked, expired and used up", () => {
    expect(inviteProblem(base, now)).toBeNull();
    expect(inviteProblem({ ...base, revokedAt: now }, now)).toBe("revoked");
    expect(inviteProblem({ ...base, expiresAt: now }, now)).toBe("expired");
    expect(inviteProblem({ ...base, expiresAt: new Date("2026-12-10T00:00:00Z") }, now)).toBeNull();
    expect(inviteProblem({ ...base, maxUses: 2, uses: 2 }, now)).toBe("used_up");
    expect(inviteProblem({ ...base, maxUses: 2, uses: 1 }, now)).toBeNull();
  });
  it("computes an expiry", () => {
    expect(inviteExpiry(now, null)).toBeNull();
    expect(inviteExpiry(now, 7)?.toISOString()).toBe("2026-12-16T12:00:00.000Z");
  });
});

describe("group matches", () => {
  it("rejects non-members and adds guests", () => {
    const members = new Set(["a", "b"]);
    expect(
      groupMatchCheck(members, [
        { id: "a", isGuest: false },
        { id: "b", isGuest: false },
        { id: "c", isGuest: false },
        { id: "g", isGuest: true },
      ]),
    ).toEqual({ notMembers: ["c"], guestsToAdd: ["g"] });
  });
});

describe("changing a match's group", () => {
  it("any registered participant may, unless the match is void", () => {
    expect(canChangeMatchGroup("confirmed", ["a", "b"], "a")).toBeNull();
    expect(canChangeMatchGroup("pending", ["a", "b"], "b")).toBeNull();
    expect(canChangeMatchGroup("disputed", ["a"], "a")).toBeNull();
    expect(canChangeMatchGroup("pending", ["a", "b"], "x")).toBe("not_a_participant");
    expect(canChangeMatchGroup("void", ["a"], "a")).toBe("match_void");
  });
});
