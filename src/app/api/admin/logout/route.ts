import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rejectCrossOriginWrite } from "@/lib/request-security";

export async function POST(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ message: "Unable to complete sign out." }, { status: 503 });
  }
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error(`[admin] sign out failed (${error.status ?? "unknown"}): ${error.message}`);
    return NextResponse.json({ message: "Unable to complete sign out." }, { status: 503 });
  }

  return NextResponse.json({ message: "Signed out." });
}
