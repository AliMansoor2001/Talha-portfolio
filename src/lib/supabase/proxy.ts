import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { isAdminSessionExpired } from "@/lib/admin-session";
import { getSupabaseConfig } from "./config";

function isProtectedAdminRequest(pathname: string) {
  if (pathname === "/admin") return true;
  if (pathname.startsWith("/admin/")) return pathname !== "/admin/login";
  if (pathname === "/api/admin") return true;
  if (!pathname.startsWith("/api/admin/")) return false;
  return pathname !== "/api/admin/login" && pathname !== "/api/admin/logout";
}

export async function updateSupabaseSession(request: NextRequest) {
  const config = getSupabaseConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data: claimsData } = await supabase.auth.getClaims();
  if (
    isProtectedAdminRequest(request.nextUrl.pathname) &&
    claimsData?.claims &&
    isAdminSessionExpired(claimsData.claims.auth_time)
  ) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      console.error(`[admin] expired session cleanup failed (${error.status ?? "unknown"}): ${error.message}`);
    }

    const expiredResponse = request.nextUrl.pathname.startsWith("/api/")
      ? NextResponse.json({ message: "Administrator session expired." }, { status: 401 })
      : NextResponse.redirect(new URL("/admin/login?reason=session-expired", request.url));
    response.cookies.getAll().forEach((cookie) => expiredResponse.cookies.set(cookie));
    return expiredResponse;
  }

  return response;
}
