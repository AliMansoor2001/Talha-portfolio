import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ message: "Resume download is not configured." }, { status: 503 });
  }

  const { data: asset, error } = await supabase
    .from("site_settings")
    .select("resume_file_path, resume_file_name, resume_bucket")
    .eq("id", "site")
    .eq("resume_is_public", true)
    .maybeSingle();
  if (error) {
    console.error(`[resume] metadata query failed (${error.code}): ${error.message}`);
    return NextResponse.json({ message: "The resume is temporarily unavailable." }, { status: 503 });
  }
  if (!asset?.resume_file_path || !asset.resume_file_name) {
    return NextResponse.json({ message: "No resume has been published." }, { status: 404 });
  }

  const { data, error: signingError } = await supabase.storage
    .from(asset.resume_bucket)
    .createSignedUrl(asset.resume_file_path, 60, { download: asset.resume_file_name });
  if (signingError) {
    console.error(`[resume] URL signing failed (${signingError.name}): ${signingError.message}`);
    return NextResponse.json({ message: "The resume is temporarily unavailable." }, { status: 503 });
  }

  return NextResponse.redirect(data.signedUrl, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
