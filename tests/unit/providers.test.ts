import { describe, expect, it } from "vitest";
import { devLoginEnabled, enabledProviders, isAdminEmail, isProviderId } from "@/lib/providers";

describe("enabledProviders", () => {
  it("is empty without configuration", () => {
    expect(enabledProviders({})).toEqual([]);
  });

  it("enables a provider only when all its values are set", () => {
    expect(enabledProviders({ GOOGLE_CLIENT_ID: "id" })).toEqual([]);
    expect(enabledProviders({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: " " })).toEqual([]);
    expect(enabledProviders({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" }).map((p) => p.id)).toEqual(["google"]);
  });

  it("lists all configured providers in a fixed order", () => {
    const env = {
      OIDC_ISSUER: "https://auth.example.com",
      OIDC_CLIENT_ID: "i",
      OIDC_CLIENT_SECRET: "s",
      OIDC_NAME: "Authentik",
      MICROSOFT_CLIENT_ID: "i",
      MICROSOFT_CLIENT_SECRET: "s",
      APPLE_CLIENT_ID: "i",
      APPLE_CLIENT_SECRET: "s",
      GOOGLE_CLIENT_ID: "i",
      GOOGLE_CLIENT_SECRET: "s",
    };
    expect(enabledProviders(env)).toEqual([
      { id: "google", name: "Google" },
      { id: "microsoft", name: "Microsoft" },
      { id: "apple", name: "Apple" },
      { id: "oidc", name: "Authentik" },
    ]);
  });

  it("gives the generic OIDC provider a default name", () => {
    const env = { OIDC_ISSUER: "https://x", OIDC_CLIENT_ID: "i", OIDC_CLIENT_SECRET: "s" };
    expect(enabledProviders(env)[0].name).toBe("OpenID Connect");
  });
});

describe("isProviderId", () => {
  it("accepts only enabled providers", () => {
    const env = { GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s" };
    expect(isProviderId("google", env)).toBe(true);
    expect(isProviderId("microsoft", env)).toBe(false);
    expect(isProviderId(null, env)).toBe(false);
  });
});

describe("devLoginEnabled", () => {
  it("is on in development only, or when explicitly enabled", () => {
    expect(devLoginEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(devLoginEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(devLoginEnabled({ NODE_ENV: "production", ENABLE_DEV_LOGIN: "1" })).toBe(true);
    expect(devLoginEnabled({ NODE_ENV: "test" })).toBe(false);
  });
});

describe("isAdminEmail", () => {
  const env = { ADMIN_EMAILS: " Jorgen@Example.com , other@example.com,," };
  it("matches case-insensitively and ignores spaces", () => {
    expect(isAdminEmail("jorgen@example.com", env)).toBe(true);
    expect(isAdminEmail("OTHER@example.com ", env)).toBe(true);
  });
  it("rejects others and empty values", () => {
    expect(isAdminEmail("someone@example.com", env)).toBe(false);
    expect(isAdminEmail(null, env)).toBe(false);
    expect(isAdminEmail("", { ADMIN_EMAILS: "" })).toBe(false);
  });
});
