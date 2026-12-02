import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rejectCrossOriginWrite } from "@/lib/request-security";
import { storageBuckets } from "@/lib/storage-buckets";

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

const requestSchema = z.object({
  kind: z.enum(["certificate", "project", "content", "resume"]),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string(),
  size: z.number().int().positive(),
  projectId: z.uuid().optional(),
  contentPageId: z.uuid().optional(),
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
    return NextResponse.json({ message: "Submit valid file details." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Submit valid file details." }, { status: 400 });
  }

  const { kind, mimeType, size, projectId, contentPageId } = parsed.data;
  const allowedTypes =
    kind === "resume"
      ? ["application/pdf"]
      : kind === "certificate"
        ? ["application/pdf", "image/jpeg", "image/png", "image/webp"]
        : Object.keys(extensions);
  const maxBytes = (kind === "project" || kind === "content") && mimeType.startsWith("video/")
    ? 100 * 1024 * 1024
    : 20 * 1024 * 1024;
  if (!allowedTypes.includes(mimeType) || !extensions[mimeType] || size > maxBytes) {
    return NextResponse.json({ message: "This file type or size is not allowed." }, { status: 415 });
  }
  if (kind === "project" && (!projectId || contentPageId)) {
    return NextResponse.json({ message: "A project must be selected before uploading media." }, { status: 400 });
  }
  if (kind === "content" && (!contentPageId || projectId)) {
    return NextResponse.json({ message: "A saved detail page must be selected before uploading media." }, { status: 400 });
  }
  if (kind !== "project" && kind !== "content" && (projectId || contentPageId)) {
    return NextResponse.json({ message: "This upload does not accept a project id." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ message: "File storage is not configured." }, { status: 503 });
  }
  if (projectId) {
    const { data: project, error } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle();
    if (error || !project) {
      return NextResponse.json({ message: "The selected project could not be verified." }, { status: 404 });
    }
  }
  if (contentPageId) {
    const { data: page, error } = await supabase
      .from("content_pages")
      .select("id")
      .eq("id", contentPageId)
      .maybeSingle();
    if (error || !page) {
      return NextResponse.json({ message: "The selected detail page could not be verified." }, { status: 404 });
    }
  }

  const safeName = parsed.data.fileName.replace(/[^A-Za-z0-9._-]/g, "-").slice(-120) || "upload";
  const path = kind === "resume"
    ? `resume/${randomUUID()}.${extensions[mimeType]}`
    : kind === "certificate"
      ? `certificates/${randomUUID()}.${extensions[mimeType]}`
      : kind === "content"
        ? `content/${contentPageId}/${randomUUID()}.${extensions[mimeType]}`
        : `projects/${projectId}/${randomUUID()}.${extensions[mimeType]}`;
  const bucket = kind === "content" ? storageBuckets.project : storageBuckets[kind];

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUploadUrl(path, { upsert: false });
  if (error) {
    console.error(`[admin] signed upload URL failed (${error.name}): ${error.message}`);
    return NextResponse.json({ message: "A secure upload could not be created." }, { status: 503 });
  }
  return NextResponse.json({ path, bucket, token: data.token, fileName: safeName });
}
