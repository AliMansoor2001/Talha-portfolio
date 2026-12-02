import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StorageBucket } from "@/lib/storage-buckets";

type UploadVerification =
  | { valid: true }
  | { valid: false; reason: "missing" | "invalid" | "unavailable" };

export async function verifyAdminUpload(
  path: string,
  bucket: StorageBucket,
  allowedPrefix: string,
  allowedMimeTypes: readonly string[],
  maxBytes: number,
): Promise<UploadVerification> {
  if (!path.startsWith(allowedPrefix) || path.includes("..")) {
    return { valid: false, reason: "invalid" };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return { valid: false, reason: "unavailable" };

  const separator = path.lastIndexOf("/");
  const folder = path.slice(0, separator);
  const filename = path.slice(separator + 1);
  const { data: files, error } = await admin.storage
    .from(bucket)
    .list(folder, { search: filename, limit: 10 });
  if (error) {
    console.error(`[admin] uploaded file verification failed (${error.name}): ${error.message}`);
    return { valid: false, reason: "unavailable" };
  }

  const file = files.find((item) => item.name === filename);
  if (!file?.metadata) return { valid: false, reason: "missing" };
  const mimeType = file.metadata.mimetype;
  const size = Number(file.metadata.size);
  return typeof mimeType === "string" &&
    allowedMimeTypes.includes(mimeType) &&
    Number.isFinite(size) &&
    size > 0 &&
    size <= maxBytes
    ? { valid: true }
    : { valid: false, reason: "invalid" };
}
