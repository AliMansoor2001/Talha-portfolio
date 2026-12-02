"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { storageBuckets } from "@/lib/storage-buckets";

export type AdminUploadKind = "certificate" | "content" | "project" | "resume";

const allowedTypes: Record<AdminUploadKind, string[]> = {
  certificate: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
  content: ["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"],
  project: ["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"],
  resume: ["application/pdf"],
};

function matchesFileSignature(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "application/pdf") {
    return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return Array.from(bytes.slice(0, 8)).join(",") === "137,80,78,71,13,10,26,10";
  }
  if (mimeType === "image/webp") {
    return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (mimeType === "video/mp4") {
    return String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
  }
  if (mimeType === "video/webm") {
    return Array.from(bytes.slice(0, 4)).join(",") === "26,69,223,163";
  }
  return false;
}

export async function uploadAdminFile(
  file: File,
  kind: AdminUploadKind,
  projectId?: string,
  contentPageId?: string,
) {
  const maxBytes = (kind === "project" || kind === "content") && file.type.startsWith("video/")
    ? 100 * 1024 * 1024
    : 20 * 1024 * 1024;
  if (!allowedTypes[kind].includes(file.type)) {
    throw new Error("Choose an allowed PDF, JPEG, PNG, WebP, MP4, or WebM file.");
  }
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error(`This file must be smaller than ${maxBytes / 1024 / 1024} MB.`);
  }
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (header.length < 8 || !matchesFileSignature(file.type, header)) {
    throw new Error("The file content does not match an allowed file type.");
  }
  if (kind === "project" && !projectId) {
    throw new Error("Save a project before uploading its media.");
  }
  if (kind === "content" && !contentPageId) {
    throw new Error("Save the detail page before uploading its media.");
  }

  const response = await fetch("/api/admin/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind,
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
      projectId,
      contentPageId,
    }),
  });
  const result = (await response.json()) as {
    path?: string;
    bucket?: string;
    token?: string;
    fileName?: string;
    message?: string;
  };
  if (!response.ok || !result.path || !result.bucket || !result.token || !result.fileName) {
    throw new Error(result.message ?? "A secure upload could not be created.");
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase file storage is not configured.");
  const { error } = await supabase.storage
    .from(result.bucket)
    .uploadToSignedUrl(result.path, result.token, file, { contentType: file.type });
  if (error) {
    throw new Error("The file could not be uploaded. Please try again.");
  }

  return {
    path: result.path,
    fileName: result.fileName,
    mimeType: file.type,
  };
}

export async function removeAdminUpload(path: string) {
  const bucket = path.startsWith("certificates/")
    ? storageBuckets.certificate
    : path.startsWith("resume/")
      ? storageBuckets.resume
      : path.startsWith("projects/") || path.startsWith("content/")
        ? storageBuckets.project
        : null;
  if (!bucket) throw new Error("This file cannot be removed through the upload flow.");
  const response = await fetch("/api/admin/upload", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, bucket }),
  });
  if (!response.ok) throw new Error("The unused uploaded file could not be removed.");
}
