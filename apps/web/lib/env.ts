import { z } from "zod";

const publicEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

/** Public Supabase config, or null when the app is run without a backend configured. */
export function getSupabaseEnv() {
  const parsed = publicEnv.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return parsed.success
    ? {
        url: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
        anonKey: parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      }
    : null;
}
