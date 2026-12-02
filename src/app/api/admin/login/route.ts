import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdminSessionExpiresAt } from "@/lib/admin-session";
import { rejectCrossOriginWrite } from "@/lib/request-security";

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function POST(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;

  const allowedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!getSupabaseConfig() || !allowedEmail || !createSupabaseAdminClient()) {
    return NextResponse.json({ message: "Admin access is not configured yet." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Enter a valid email address and password." }, { status: 400 });
  }
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Enter a valid email address and password." }, { status: 400 });
  }
  if (parsed.data.email.toLowerCase() !== allowedEmail) {
    return NextResponse.json({ message: "The supplied credentials could not be verified." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ message: "Admin access is not configured yet." }, { status: 503 });
  }

  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    return NextResponse.json({ message: "The supplied credentials could not be verified." }, { status: 401 });
  }

  if (
    data.user.email?.toLowerCase() !== allowedEmail ||
    data.user.app_metadata.role !== "portfolio_admin"
  ) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.json({ message: "This account is not authorized for portfolio administration." }, { status: 403 });
  }

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsData?.claims) {
  console.log("[admin] Available JWT claim names:", Object.keys(claimsData.claims));
  console.log("[admin] Auth timestamp:", claimsData.claims.auth_time);
}
  if (claimsError || !claimsData?.claims) {
    console.error(
      `[admin] sign-in token claims could not be verified (${claimsError?.status ?? "unknown"}): ${claimsError?.message ?? "claims unavailable"}`,
    );
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      console.error(`[admin] sign-in session cleanup failed (${signOutError.status ?? "unknown"}): ${signOutError.message}`);
    }
    return NextResponse.json({
      message: "The sign-in session could not be verified. Please try again.",
    }, { status: 503 });
  }

  const expiresAt = getAdminSessionExpiresAt(claimsData.claims.auth_time);
  if (expiresAt === null) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      console.error(`[admin] missing timestamp cleanup failed (${signOutError.status ?? "unknown"}): ${signOutError.message}`);
    }
    return NextResponse.json({
      message: "The verified auth_time claim is missing. Apply migration 202611240002 and enable the Supabase custom access token hook.",
    }, { status: 503 });
  }
  if (Date.now() >= expiresAt) {
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      console.error(`[admin] expired sign-in cleanup failed (${signOutError.status ?? "unknown"}): ${signOutError.message}`);
    }
    return NextResponse.json({
      message: "The sign-in session has expired. Please sign in again.",
    }, { status: 401 });
  }

  return NextResponse.json({ message: "Signed in." });
}
