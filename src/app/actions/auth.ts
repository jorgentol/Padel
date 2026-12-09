"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { slugify } from "@/domain/handle";
import { getAuth } from "@/lib/auth";
import { devLoginEnabled, isProviderId } from "@/lib/providers";

export async function signInWith(formData: FormData): Promise<void> {
  const provider = formData.get("provider");
  if (!isProviderId(provider)) redirect("/login?error=provider");
  const result = await getAuth().api.signInSocial({
    body: { provider, callbackURL: "/", errorCallbackURL: "/login?error=oauth" },
    headers: await headers(),
  });
  if (!result.url) redirect("/login?error=oauth");
  redirect(result.url);
}

export async function linkLogin(formData: FormData): Promise<void> {
  const provider = formData.get("provider");
  if (!isProviderId(provider)) redirect("/settings");
  const result = await getAuth().api.linkSocialAccount({
    body: { provider, callbackURL: "/settings", errorCallbackURL: "/settings?error=link" },
    headers: await headers(),
  });
  redirect(result.url);
}

export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/");
}

const DEV_PASSWORD = "dev-login-only-password";
const devName = z.string().trim().min(1).max(40);

/** Development-only: sign in (or sign up) as a test user by name. */
export async function devSignIn(formData: FormData): Promise<void> {
  if (!devLoginEnabled()) redirect("/login");
  const parsed = devName.safeParse(formData.get("name"));
  if (!parsed.success) redirect("/login?error=dev");
  const name = parsed.data;
  const email = `${slugify(name) || "player"}@dev.local`;
  const auth = getAuth();
  const hdrs = await headers();
  try {
    await auth.api.signInEmail({ body: { email, password: DEV_PASSWORD }, headers: hdrs });
  } catch {
    await auth.api.signUpEmail({ body: { name, email, password: DEV_PASSWORD }, headers: hdrs });
  }
  redirect("/");
}
