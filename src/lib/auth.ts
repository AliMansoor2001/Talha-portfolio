import "server-only";

import { redirect } from "next/navigation";
import { getAdminSessionExpiresAt } from "@/lib/admin-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getPortfolioAdminSession() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const supabase = await createSupabaseServerClient();
  if (!adminEmail || !supabase) {
    return { user: null, expiresAt: null, expired: false };
  }

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims) {
    return { user: null, expiresAt: null, expired: false };
  }
  const expiresAt = getAdminSessionExpiresAt(claimsData.claims.auth_time);
  if (expiresAt === null || Date.now() >= expiresAt) {
    return { user: null, expiresAt, expired: true };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { user: null, expiresAt, expired: false };
  }

  const isAllowedAdmin =
    data.user.email?.toLowerCase() === adminEmail &&
    data.user.app_metadata.role === "portfolio_admin";
  if (!isAllowedAdmin) {
    return { user: null, expiresAt, expired: false };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  return profileError || profile?.role !== "admin"
    ? { user: null, expiresAt, expired: false }
    : { user: data.user, expiresAt, expired: false };
}

export async function getPortfolioAdmin() {
  const { user } = await getPortfolioAdminSession();
  return user;
}

export async function requirePortfolioAdmin() {
  const session = await getPortfolioAdminSession();
  if (!session.user) {
    redirect(session.expired ? "/admin/login?reason=session-expired" : "/admin/login");
  }
  return session.user;
}

export async function requirePortfolioAdminSession() {
  const session = await getPortfolioAdminSession();
  if (!session.user) {
    redirect(session.expired ? "/admin/login?reason=session-expired" : "/admin/login");
  }
  return { user: session.user, expiresAt: session.expiresAt };
}

export async function requirePortfolioAdminForApi() {
  const user = await getPortfolioAdmin();
  return user ? { user } : { user: null };
}
