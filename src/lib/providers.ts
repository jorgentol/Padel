// Which login providers are enabled. A provider is on only when its
// environment variables are set (docs/design.md section 3).

export type ProviderId = "google" | "microsoft" | "apple" | "oidc";

export interface ProviderInfo {
  id: ProviderId;
  /** Label shown on the login button. */
  name: string;
}

type Env = Record<string, string | undefined>;

const has = (env: Env, ...keys: string[]) => keys.every((key) => (env[key] ?? "").trim() !== "");

export function enabledProviders(env: Env = process.env): ProviderInfo[] {
  const providers: ProviderInfo[] = [];
  if (has(env, "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET")) providers.push({ id: "google", name: "Google" });
  if (has(env, "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET")) providers.push({ id: "microsoft", name: "Microsoft" });
  if (has(env, "APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET")) providers.push({ id: "apple", name: "Apple" });
  if (has(env, "OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET")) {
    providers.push({ id: "oidc", name: env.OIDC_NAME?.trim() || "OpenID Connect" });
  }
  return providers;
}

export function isProviderId(value: unknown, env: Env = process.env): value is ProviderId {
  return enabledProviders(env).some((p) => p.id === value);
}

/** The development-only test login (email + fixed password), never in production. */
export function devLoginEnabled(env: Env = process.env): boolean {
  return env.NODE_ENV === "development" || env.ENABLE_DEV_LOGIN === "1";
}

export function adminEmails(env: Env = process.env): Set<string> {
  return new Set(
    (env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(email: string | null | undefined, env: Env = process.env): boolean {
  return !!email && adminEmails(env).has(email.trim().toLowerCase());
}
