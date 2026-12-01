import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

/** Refreshes the auth session on every request and forwards updated cookies. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = getSupabaseEnv();
  if (!env) return response;

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // getUser() revalidates the JWT with Supabase; never trust getSession() on the server.
  const { data } = await supabase.auth.getUser();

  const needsAuth = ["/library", "/account", "/job"].some((p) =>
    request.nextUrl.pathname.startsWith(p),
  );
  if (needsAuth && !data.user) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = `?signin=1&next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  return response;
}
