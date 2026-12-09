import { describe, expect, it } from "vitest";
import {
  HANDLE_MAX,
  handleCandidates,
  normalizeHandle,
  pickHandle,
  slugify,
  validateHandle,
} from "@/domain/handle";

describe("slugify", () => {
  it("lowercases and joins words with dashes", () => {
    expect(slugify("Jorgen van Tol")).toBe("jorgen-van-tol");
  });

  it("strips accents and special letters", () => {
    expect(slugify("Jörgen Ærø Straße")).toBe("jorgen-aero-strasse");
    expect(slugify("Élodie")).toBe("elodie");
  });

  it("collapses punctuation and trims dashes", () => {
    expect(slugify("  --Mr. O'Neil!! ")).toBe("mr-o-neil");
  });

  it("limits the length and does not end with a dash", () => {
    const slug = slugify("a".repeat(29) + " bcd");
    expect(slug.length).toBeLessThanOrEqual(HANDLE_MAX);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("returns an empty string for names without letters or digits", () => {
    expect(slugify("☺☺")).toBe("");
  });
});

describe("validateHandle", () => {
  it("accepts simple handles", () => {
    expect(validateHandle("jorgen")).toBeNull();
    expect(validateHandle("jorgen-2")).toBeNull();
    expect(validateHandle("abc")).toBeNull();
  });

  it("rejects too short and too long", () => {
    expect(validateHandle("ab")).toBe("too_short");
    expect(validateHandle("a".repeat(31))).toBe("too_long");
  });

  it("rejects bad characters, leading/trailing and double dashes", () => {
    expect(validateHandle("Jorgen")).toBe("invalid_characters");
    expect(validateHandle("jor gen")).toBe("invalid_characters");
    expect(validateHandle("-jorgen")).toBe("invalid_characters");
    expect(validateHandle("jorgen-")).toBe("invalid_characters");
    expect(validateHandle("jor--gen")).toBe("invalid_characters");
    expect(validateHandle("jörgen")).toBe("invalid_characters");
  });

  it("rejects reserved words", () => {
    expect(validateHandle("admin")).toBe("reserved");
    expect(validateHandle("settings")).toBe("reserved");
  });
});

describe("normalizeHandle", () => {
  it("trims and lowercases", () => {
    expect(normalizeHandle("  Jorgen ")).toBe("jorgen");
  });
});

describe("handleCandidates / pickHandle", () => {
  it("uses the slug of the name when free", () => {
    expect(pickHandle("Jorgen", () => false)).toBe("jorgen");
  });

  it("adds a number when taken", () => {
    const taken = new Set(["jorgen", "jorgen-2"]);
    expect(pickHandle("Jorgen", (h) => taken.has(h))).toBe("jorgen-3");
  });

  it("falls back when the name gives no usable slug", () => {
    expect(pickHandle("Al", () => false, "al.bundy")).toBe("al-bundy");
    expect(pickHandle("☺", () => false)).toBe("player");
    expect(pickHandle("Admin", () => false, "x")).toBe("player");
  });

  it("keeps suffixed candidates within the maximum length", () => {
    const gen = handleCandidates("a".repeat(40));
    const first = gen.next().value as string;
    const second = gen.next().value as string;
    expect(first.length).toBe(HANDLE_MAX);
    expect(second.length).toBeLessThanOrEqual(HANDLE_MAX);
    expect(second.endsWith("-2")).toBe(true);
  });

  it("produces only valid handles", () => {
    for (const name of ["Jorgen van Tol", "x", "Ærø", "a".repeat(50), "admin"]) {
      const gen = handleCandidates(name);
      for (let i = 0; i < 3; i++) expect(validateHandle(gen.next().value as string)).toBeNull();
    }
  });
});
