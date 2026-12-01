import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pubKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && pubKey);
}

export function getSupabaseAdminKey(): string | undefined {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && getSupabaseAdminKey());
}

/**
 * Creates a server-only Supabase client.
 * Uses the Service Role / Secret key when configured (bypasses RLS for admin ops),
 * otherwise falls back to the publishable key for public reads & SECURITY DEFINER RPCs.
 */
export function createServerDataClient(requirePrivileged = false) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const adminKey = getSupabaseAdminKey();
  const pubKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (requirePrivileged && !adminKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) is not set. Add it in Vercel Project Settings -> Environment Variables to enable Admin Dashboard edits."
    );
  }

  const key = adminKey || pubKey;
  if (!key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_SERVICE_ROLE_KEY)."
    );
  }

  return createSupabaseJsClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
