import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { AppError } from "../errors";
export async function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new AppError(
      "PERSISTENCE_DISABLED",
      "Saving to your account isn’t available right now. Your plans are still saved on this device.",
      503,
    );
  // Native app: the user's Supabase access token arrives as a bearer token.
  // Database RLS still enforces ownership via auth.uid() from this JWT.
  const bearer = (await headers())
    .get("authorization")
    ?.match(/^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
  if (bearer)
    return createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      getAll() {
        return jar.getAll();
      },
      setAll(items) {
        for (const item of items) jar.set(item.name, item.value, item.options);
      },
    },
  });
}
export async function currentUser() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )
    return null;
  try {
    const db = await supabase();
    const { data } = await db.auth.getUser();
    return data.user;
  } catch {
    return null;
  }
}
export async function requireUser() {
  const db = await supabase();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user)
    throw new AppError(
      "SIGN_IN_REQUIRED",
      "Sign in to save or share plans across devices.",
      401,
    );
  return { db, user: data.user };
}

/**
 * Server-only client with the secret (service role) key, for data no person owns, such as
 * sponsored campaigns. Never sent to the app. Requires SUPABASE_SECRET_KEY.
 */
export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new AppError(
      "SERVICE_DISABLED",
      "Sponsored placements need SUPABASE_SECRET_KEY on the server.",
      503,
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * The server's own database client, for the functions only the server may call (usage
 * counters, community signals, analytics, entitlements). It uses the server key, which a
 * Supabase Edge Function receives automatically and which is never sent to the app. Without
 * that key (local development) it falls back to the request's client.
 */
export async function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return supabase();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
