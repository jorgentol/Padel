import "server-only";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { ensurePlayerForUser } from "@/lib/players";
import { devLoginEnabled } from "@/lib/providers";

function buildOptions() {
  const env = process.env;
  const baseURL = env.BETTER_AUTH_URL || "http://localhost:3000";
  const set = (v: string | undefined) => (v ?? "").trim() !== "";

  const socialProviders: NonNullable<BetterAuthOptions["socialProviders"]> = {};
  if (set(env.GOOGLE_CLIENT_ID) && set(env.GOOGLE_CLIENT_SECRET)) {
    socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET! };
  }
  if (set(env.MICROSOFT_CLIENT_ID) && set(env.MICROSOFT_CLIENT_SECRET)) {
    socialProviders.microsoft = {
      clientId: env.MICROSOFT_CLIENT_ID!,
      clientSecret: env.MICROSOFT_CLIENT_SECRET!,
      tenantId: "common", // personal and work/school accounts
    };
  }
  if (set(env.APPLE_CLIENT_ID) && set(env.APPLE_CLIENT_SECRET)) {
    socialProviders.apple = { clientId: env.APPLE_CLIENT_ID!, clientSecret: env.APPLE_CLIENT_SECRET! };
  }

  const oidcEnabled = set(env.OIDC_ISSUER) && set(env.OIDC_CLIENT_ID) && set(env.OIDC_CLIENT_SECRET);
  const plugins = [
    ...(oidcEnabled
      ? [
          genericOAuth({
            config: [
              {
                providerId: "oidc",
                name: env.OIDC_NAME || "OpenID Connect",
                discoveryUrl: `${env.OIDC_ISSUER!.replace(/\/+$/, "")}/.well-known/openid-configuration`,
                clientId: env.OIDC_CLIENT_ID!,
                clientSecret: env.OIDC_CLIENT_SECRET!,
                scopes: ["openid", "email", "profile"],
                pkce: true,
              },
            ],
          }),
        ]
      : []),
    nextCookies(), // must be last: lets server actions set auth cookies
  ];

  return {
    appName: "Padel Games",
    baseURL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [baseURL],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    socialProviders,
    // Development-only test login, see src/app/login/dev-login.tsx.
    emailAndPassword: { enabled: devLoginEnabled(), autoSignIn: true },
    account: {
      // Same verified email from another provider -> same user.
      accountLinking: { enabled: true, allowDifferentEmails: false },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 60, // 60 days: people sign in once on their phone
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: baseURL.startsWith("https://"),
    },
    onAPIError: { errorURL: "/login" },
    databaseHooks: {
      user: {
        create: {
          // Every new login gets a player profile right away.
          after: async (created) => {
            await ensurePlayerForUser(created);
          },
        },
      },
    },
    plugins,
  } satisfies BetterAuthOptions;
}

type Auth = ReturnType<typeof betterAuth<ReturnType<typeof buildOptions>>>;

// Created on first use, so building the app does not need secrets or a database.
const globalForAuth = globalThis as unknown as { padelAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.padelAuth ??= betterAuth(buildOptions());
  return globalForAuth.padelAuth;
}
