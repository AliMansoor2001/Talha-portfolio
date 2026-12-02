import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { rejectCrossOriginWrite } from "@/lib/request-security";
import { storageBuckets, type StorageBucket } from "@/lib/storage-buckets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";

const removeSchema = z.object({
  path: z.string().min(1).max(500),
  bucket: z.enum(["project-media", "certificates", "resumes"]),
});

export async function DELETE(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;
  if (!(await getPortfolioAdmin())) {
    return NextResponse.json({ message: "Administrator access is required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Submit valid file details." }, { status: 400 });
  }
  const parsed = removeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "This file path cannot be removed." }, { status: 400 });
  }
  const expectedBucket: StorageBucket | null =
    parsed.data.path.startsWith("certificates/") ? storageBuckets.certificate
      : parsed.data.path.startsWith("resume/") ? storageBuckets.resume
        : parsed.data.path.startsWith("projects/") ? storageBuckets.project
          : null;
  if (!expectedBucket || parsed.data.bucket !== expectedBucket) {
    return NextResponse.json({ message: "This file path cannot be removed." }, { status: 400 });
  }
  const pathAllowed =
    expectedBucket === storageBuckets.project
      ? /^(?:projects|content)\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(?:jpg|png|webp|pdf|mp4|webm)$/i.test(parsed.data.path)
      : expectedBucket === storageBuckets.certificate
        ? /^certificates\/[a-f0-9-]{36}\.(?:jpg|png|webp|pdf)$/i.test(parsed.data.path)
        : /^resume\/[a-f0-9-]{36}\.pdf$/i.test(parsed.data.path);
  if (!pathAllowed) {
    return NextResponse.json({ message: "This file path cannot be removed." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ message: "File storage is not configured." }, { status: 503 });
  const { error } = await admin.storage.from(expectedBucket).remove([parsed.data.path]);
  if (error) {
    console.error(`[admin] uploaded file cleanup failed (${error.name}): ${error.message}`);
    return NextResponse.json({ message: "The uploaded file could not be removed." }, { status: 503 });
  }
  return NextResponse.json({ message: "Unused upload removed." });
}
