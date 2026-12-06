import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

/**
 * Privileged server-only Supabase client using the service role key.
 * NEVER import or expose this in client components.
 */
export function createSupabaseAdminClient() {
  const env = getEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase service role configuration is missing");
  }
  return createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
