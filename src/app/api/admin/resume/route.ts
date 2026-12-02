import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rejectCrossOriginWrite } from "@/lib/request-security";
import { verifyAdminUpload } from "@/lib/admin-storage";
import { storageBuckets } from "@/lib/storage-buckets";

const resumeSchema = z.object({
  path: z.string().regex(/^resume\/[a-f0-9-]+\.pdf$/i),
  fileName: z.string().min(1).max(120),
  mimeType: z.literal("application/pdf"),
});

export async function POST(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;
  if (!(await getPortfolioAdmin())) {
    return NextResponse.json({ message: "Administrator access is required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Submit valid resume details." }, { status: 400 });
  }
  const parsed = resumeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Only a PDF resume can be published." }, { status: 400 });
  }

  const verification = await verifyAdminUpload(
    parsed.data.path,
    storageBuckets.resume,
    "resume/",
    ["application/pdf"],
    20 * 1024 * 1024,
  );
  if (!verification.valid) {
    return NextResponse.json(
      { message: verification.reason === "unavailable"
        ? "Resume storage could not be verified."
        : "Upload a valid PDF resume before publishing it." },
      { status: verification.reason === "unavailable" ? 503 : 400 },
    );
  }

  const [supabase, admin] = await Promise.all([
    createSupabaseServerClient(),
    Promise.resolve(createSupabaseAdminClient()),
  ]);
  if (!supabase || !admin) {
    return NextResponse.json({ message: "Resume storage is not configured." }, { status: 503 });
  }

  const { data: previousAsset, error: previousError } = await supabase
    .from("site_settings")
    .select("resume_file_path, resume_bucket")
    .eq("id", "site")
    .maybeSingle();
  if (previousError || !previousAsset) {
    return NextResponse.json({ message: "The current resume could not be verified." }, { status: 503 });
  }

  const { error: saveError } = await supabase.from("site_settings").update({
    resume_file_path: parsed.data.path,
    resume_file_name: parsed.data.fileName,
    resume_mime_type: parsed.data.mimeType,
    resume_is_public: true,
    resume_bucket: storageBuckets.resume,
  }).eq("id", "site");
  if (saveError) {
    console.error(`[admin] resume metadata save failed (${saveError.code}): ${saveError.message}`);
    return NextResponse.json({ message: "The resume could not be published." }, { status: 503 });
  }

  if (previousAsset.resume_file_path && previousAsset.resume_file_path !== parsed.data.path) {
    const { error: removeError } = await admin.storage
      .from(previousAsset.resume_bucket)
      .remove([previousAsset.resume_file_path]);
    if (removeError) {
      console.error(`[admin] replaced resume cleanup failed (${removeError.name}): ${removeError.message}`);
      return NextResponse.json({
        message: "The new resume is active, but the previous file could not be removed.",
        warning: true,
      });
    }
  }
  return NextResponse.json({ message: "Resume uploaded and published." });
}
