import { createClient } from "@/lib/supabase/server";

export type Viewer = {
  id: string;
  email: string | null;
  displayName: string;
  credits: number;
  plan: string;
};

/** Current signed-in user + profile, or null. Safe to call when Supabase is unconfigured. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, credits, plan")
    .eq("id", auth.user.id)
    .maybeSingle();
  return {
    id: auth.user.id,
    email: auth.user.email ?? null,
    displayName: profile?.display_name ?? auth.user.email?.split("@")[0] ?? "You",
    credits: profile?.credits ?? 0,
    plan: profile?.plan ?? "free",
  };
}
