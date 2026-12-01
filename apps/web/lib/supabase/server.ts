import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@stemcraft/shared";
import { getSupabaseEnv } from "@/lib/env";

/** Server-side Supabase client bound to the request's session cookies. Null if unconfigured. */
export async function createClient() {
  const env = getSupabaseEnv();
  if (!env) return null;
  const store = await cookies();
  return createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the middleware refreshes the session instead.
        }
      },
    },
  });
}
