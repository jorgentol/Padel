import { describe, expect, it } from "vitest";
import { defaultLocale, isLocale, resolveLocale } from "@/i18n/locale";

describe("resolveLocale", () => {
  it("defaults to Dutch without any hints", () => {
    expect(resolveLocale(undefined, undefined)).toBe("nl");
    expect(resolveLocale(undefined, "")).toBe(defaultLocale);
  });

  it("prefers an explicit cookie over the browser language", () => {
    expect(resolveLocale("en", "nl-NL,nl;q=0.9")).toBe("en");
    expect(resolveLocale("nl", "en-US,en;q=0.9")).toBe("nl");
  });

  it("ignores an unknown cookie value", () => {
    expect(resolveLocale("de", "en-GB")).toBe("en");
  });

  it("uses the first supported browser language", () => {
    expect(resolveLocale(undefined, "en-US,en;q=0.9,nl;q=0.8")).toBe("en");
    expect(resolveLocale(undefined, "fr-FR,fr;q=0.9,nl;q=0.8,en;q=0.7")).toBe("nl");
  });

  it("respects q-weights rather than header order", () => {
    expect(resolveLocale(undefined, "en;q=0.5,nl;q=0.9")).toBe("nl");
  });

  it("skips languages with q=0 and falls back to Dutch", () => {
    expect(resolveLocale(undefined, "en;q=0,fr")).toBe("nl");
  });

  it("handles casing and whitespace", () => {
    expect(resolveLocale(undefined, " EN-us ; q=0.8 ")).toBe("en");
  });
});

describe("isLocale", () => {
  it("accepts only supported locales", () => {
    expect(isLocale("nl")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
