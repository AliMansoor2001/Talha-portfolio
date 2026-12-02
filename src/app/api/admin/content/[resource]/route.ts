import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/database.types";
import { verifyAdminUpload } from "@/lib/admin-storage";
import { rejectCrossOriginWrite } from "@/lib/request-security";
import { adminResourceSchema, type AdminResource } from "@/lib/validation";
import { storageBuckets, type StorageBucket } from "@/lib/storage-buckets";

type RouteContext = { params: Promise<{ resource: string }> };

function isAdminResource(value: string): value is AdminResource {
  return Object.prototype.hasOwnProperty.call(adminResourceSchema, value);
}

function slugFromTitle(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 140) || "content";
}

async function saveResource(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  resource: AdminResource,
  id: string | null,
  input: unknown,
) {
  switch (resource) {
    case "experience": {
      const parsed = adminResourceSchema.experience.safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the experience fields.", status: 400 };
      const result = id
        ? await supabase.from("experiences").update(parsed.data).eq("id", id).select("id").maybeSingle()
        : await supabase.from("experiences").insert(parsed.data).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data ? { error: null, status: 200, recordId: result.data.id } : { error: "The experience record was not found.", status: 404 };
    }
    case "skill-categories": {
      const parsed = adminResourceSchema["skill-categories"].safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the category fields.", status: 400 };
      const result = id
        ? await supabase.from("skill_categories").update(parsed.data).eq("id", id).select("id").maybeSingle()
        : await supabase.from("skill_categories").insert(parsed.data).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data ? { error: null, status: 200 } : { error: "The category was not found.", status: 404 };
    }
    case "skills": {
      const parsed = adminResourceSchema.skills.safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the skill fields.", status: 400 };
      const result = id
        ? await supabase.from("skills").update(parsed.data).eq("id", id).select("id").maybeSingle()
        : await supabase.from("skills").insert(parsed.data).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data ? { error: null, status: 200, recordId: result.data.id } : { error: "The skill was not found.", status: 404 };
    }
    case "certificates": {
      const parsed = adminResourceSchema.certificates.safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the certificate fields.", status: 400 };
      if (parsed.data.file_path && !parsed.data.file_path.startsWith("certificates/")) {
        return { error: "Certificate files must use the certificate upload flow.", status: 400 };
      }
      const previous = id
        ? await supabase.from("certificates").select("file_path, storage_bucket").eq("id", id).maybeSingle()
        : null;
      if (previous?.error) return { error: "The existing certificate could not be verified.", status: 503 };
      if (id && !previous?.data) return { error: "The certificate was not found.", status: 404 };
      if (parsed.data.file_path) {
        const verification = await verifyAdminUpload(
          parsed.data.file_path,
          storageBuckets.certificate,
          "certificates/",
          ["application/pdf", "image/jpeg", "image/png", "image/webp"],
          20 * 1024 * 1024,
        );
        if (!verification.valid) {
          return {
            error: verification.reason === "unavailable"
              ? "Certificate storage could not be verified."
              : "Upload a valid certificate file before saving.",
            status: verification.reason === "unavailable" ? 503 : 400,
          };
        }
      }
      const values = {
        ...parsed.data,
        file_path: parsed.data.file_path || null,
        file_name: parsed.data.file_name || null,
        storage_bucket: parsed.data.file_path &&
          previous?.data?.file_path === parsed.data.file_path
          ? previous.data.storage_bucket
          : storageBuckets.certificate,
      };
      const result = id
        ? await supabase.from("certificates").update(values).eq("id", id).select("id").maybeSingle()
        : await supabase.from("certificates").insert(values).select("id").single();
      if (result.error) return { error: result.error.message, status: 400 };
      if (!result.data) return { error: "The certificate was not found.", status: 404 };
      if (previous?.data?.file_path && previous.data.file_path !== values.file_path) {
        const admin = createSupabaseAdminClient();
        if (!admin) return { error: "The certificate was saved, but file cleanup is not configured.", status: 503 };
        const { error: removeError } = await admin.storage
          .from(previous.data.storage_bucket)
          .remove([previous.data.file_path]);
        if (removeError) {
          console.error(`[admin] old certificate cleanup failed (${removeError.name}): ${removeError.message}`);
          return { error: "The certificate was saved, but its previous file could not be removed.", status: 503 };
        }
      }
      return result.data
        ? { error: null, status: 200, recordId: result.data.id }
        : { error: "The certificate was not found.", status: 404 };
    }
    case "projects": {
      const parsed = adminResourceSchema.projects.safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the project fields.", status: 400 };
      if (parsed.data.cover_media_id) {
        if (!id) return { error: "Save the project before selecting a cover image.", status: 400 };
        const { data: cover, error: coverError } = await supabase
          .from("project_media")
          .select("id, media_type")
          .eq("id", parsed.data.cover_media_id)
          .eq("project_id", id)
          .maybeSingle();
        if (coverError || !cover || cover.media_type !== "image") {
          return { error: "The cover must be an image attached to this project.", status: 400 };
        }
      }
      const values = { ...parsed.data, cover_media_id: parsed.data.cover_media_id || null };
      const result = id
        ? await supabase.from("projects").update(values).eq("id", id).select("id").maybeSingle()
        : await supabase.from("projects").insert(values).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data
          ? { error: null, status: 200, recordId: result.data.id }
          : { error: "The project was not found.", status: 404 };
    }
    case "content-pages": {
      const parsed = adminResourceSchema["content-pages"].safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the page fields.", status: 400 };

      if (parsed.data.content_type === "about") {
        if (!id) return { error: "The About page has not been initialized. Apply its content-page migration first.", status: 503 };
        const existing = await supabase
          .from("content_pages")
          .select("id")
          .eq("id", id)
          .eq("content_type", "about")
          .maybeSingle();
        if (existing.error) return { error: "The About page could not be verified.", status: 503 };
        if (!existing.data) return { error: "The About page was not found.", status: 404 };
        if (parsed.data.cover_media_id) {
          const { data: cover, error: coverError } = await supabase
            .from("project_media")
            .select("id, media_type")
            .eq("id", parsed.data.cover_media_id)
            .eq("content_page_id", existing.data.id)
            .maybeSingle();
          if (coverError || !cover || cover.media_type !== "image") {
            return { error: "The portrait must be an image attached to the About page.", status: 400 };
          }
        }
        const result = await supabase
          .from("content_pages")
          .update({
            title: parsed.data.title,
            summary: parsed.data.summary,
            status: parsed.data.status,
            slug: "about",
            cover_media_id: parsed.data.cover_media_id || null,
          })
          .eq("id", existing.data.id)
          .select("id, slug")
          .single();
        return result.error
          ? { error: result.error.message, status: 400 }
          : { error: null, status: 200, recordId: result.data.id, recordSlug: result.data.slug };
      }

      const owner = parsed.data.content_type === "experience"
        ? await supabase.from("experiences").select("id").eq("id", parsed.data.record_id).maybeSingle()
        : parsed.data.content_type === "skill"
          ? await supabase.from("skills").select("id").eq("id", parsed.data.record_id).maybeSingle()
          : await supabase.from("certificates").select("id").eq("id", parsed.data.record_id).maybeSingle();
      if (owner.error) return { error: "The content record could not be verified.", status: 503 };
      if (!owner.data) return { error: "The content record was not found.", status: 404 };

      const ownerColumn = parsed.data.content_type === "experience"
        ? "experience_id"
        : parsed.data.content_type === "skill"
          ? "skill_id"
          : "certificate_id";
      const existing = await supabase
        .from("content_pages")
        .select("id")
        .eq("content_type", parsed.data.content_type)
        .eq(ownerColumn, parsed.data.record_id)
        .maybeSingle();
      if (existing.error) return { error: "The detail page could not be verified.", status: 503 };
      if (parsed.data.cover_media_id) {
        if (!existing.data) {
          return { error: "Save the page before selecting a cover image.", status: 400 };
        }
        const { data: cover, error: coverError } = await supabase
          .from("project_media")
          .select("id, media_type")
          .eq("id", parsed.data.cover_media_id)
          .eq("content_page_id", existing.data.id)
          .maybeSingle();
        if (coverError || !cover || cover.media_type !== "image") {
          return { error: "The cover must be an image attached to this detail page.", status: 400 };
        }
      }

      const values = {
        content_type: parsed.data.content_type,
        experience_id: parsed.data.content_type === "experience" ? parsed.data.record_id : null,
        skill_id: parsed.data.content_type === "skill" ? parsed.data.record_id : null,
        certificate_id: parsed.data.content_type === "certificate" ? parsed.data.record_id : null,
        slug: parsed.data.slug || slugFromTitle(parsed.data.title),
        summary: parsed.data.summary,
        cover_media_id: parsed.data.cover_media_id || null,
      };
      const result = existing.data
        ? await supabase.from("content_pages").update(values).eq("id", existing.data.id).select("id, slug").single()
        : await supabase.from("content_pages").insert(values).select("id, slug").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : { error: null, status: 200, recordId: result.data.id, recordSlug: result.data.slug };
    }
    case "project-blocks": {
      const parsed = adminResourceSchema["project-blocks"].safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the project block fields.", status: 400 };

      if (parsed.data.project_id) {
        const { data: project, error: projectError } = await supabase
          .from("projects")
          .select("id")
          .eq("id", parsed.data.project_id)
          .maybeSingle();
        if (projectError) return { error: "The project could not be verified.", status: 503 };
        if (!project) return { error: "The project was not found.", status: 404 };
      } else if (parsed.data.content_page_id) {
        const { data: page, error: pageError } = await supabase
          .from("content_pages")
          .select("id")
          .eq("id", parsed.data.content_page_id)
          .maybeSingle();
        if (pageError) return { error: "The content page could not be verified.", status: 503 };
        if (!page) return { error: "The content page was not found.", status: 404 };
      } else {
        return { error: "A project or content page is required.", status: 400 };
      }

      let mediaIds: string[] = [];
      let expectedMediaType: "image" | "video" | "document" | null = null;
      switch (parsed.data.type) {
        case "image":
          mediaIds = [parsed.data.content.media_id];
          expectedMediaType = "image";
          break;
        case "gallery":
          mediaIds = parsed.data.content.media_ids;
          expectedMediaType = "image";
          break;
        case "video":
          mediaIds = [parsed.data.content.media_id];
          expectedMediaType = "video";
          break;
        case "document":
          mediaIds = [parsed.data.content.media_id];
          expectedMediaType = "document";
          break;
      }

      if (mediaIds.length && expectedMediaType) {
        const mediaQuery = supabase
          .from("project_media")
          .select("id, media_type")
          .in("id", mediaIds);
        const { data: media, error: mediaError } = parsed.data.project_id
          ? await mediaQuery.eq("project_id", parsed.data.project_id)
          : await mediaQuery.eq("content_page_id", parsed.data.content_page_id!);
        if (mediaError) return { error: "Project media could not be verified.", status: 503 };
        if (
          media.length !== mediaIds.length ||
          media.some((item) => item.media_type !== expectedMediaType)
        ) {
          return { error: "Each block must reference compatible media belonging to its project.", status: 400 };
        }
      }

      const blockValues: Database["public"]["Tables"]["project_blocks"]["Insert"] = {
        project_id: parsed.data.project_id ?? null,
        content_page_id: parsed.data.content_page_id ?? null,
        type: parsed.data.type,
        content: parsed.data.content,
        sort_order: parsed.data.sort_order,
      };
      const updateQuery = supabase
        .from("project_blocks")
        .update(blockValues)
        .eq("id", id ?? "");
      const result = id
        ? parsed.data.project_id
          ? await updateQuery.eq("project_id", parsed.data.project_id).select("id").maybeSingle()
          : await updateQuery.eq("content_page_id", parsed.data.content_page_id!).select("id").maybeSingle()
        : await supabase.from("project_blocks").insert(blockValues).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data
          ? { error: null, status: 200, recordId: result.data.id }
          : { error: "The project block was not found.", status: 404 };
    }
    case "project-media": {
      const parsed = adminResourceSchema["project-media"].safeParse(input);
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the media fields.", status: 400 };
      const ownerId = parsed.data.project_id ?? parsed.data.content_page_id;
      const ownerPrefix = parsed.data.project_id
        ? `projects/${parsed.data.project_id}/`
        : `content/${parsed.data.content_page_id}/`;
      if (!ownerId || !parsed.data.file_path.startsWith(ownerPrefix)) {
        return { error: "Media must use the upload flow for its owning content.", status: 400 };
      }
      const ownerCheck = parsed.data.project_id
        ? await supabase.from("projects").select("id").eq("id", ownerId).maybeSingle()
        : await supabase.from("content_pages").select("id").eq("id", ownerId).maybeSingle();
      if (ownerCheck.error) return { error: "The media owner could not be verified.", status: 503 };
      if (!ownerCheck.data) return { error: "The media owner was not found.", status: 404 };
      const previous = id
        ? await supabase.from("project_media").select("file_path, storage_bucket, project_id, content_page_id").eq("id", id).maybeSingle()
        : null;
      if (previous?.error) return { error: "The existing media could not be verified.", status: 503 };
      if (id && !previous?.data) return { error: "The project media was not found.", status: 404 };
      if (previous?.data && (
        previous.data.project_id !== (parsed.data.project_id ?? null) ||
        previous.data.content_page_id !== (parsed.data.content_page_id ?? null)
      )) {
        return { error: "Media cannot be reassigned to a different content record.", status: 400 };
      }
      const bucket: StorageBucket = previous?.data?.file_path === parsed.data.file_path
        ? previous.data.storage_bucket
        : storageBuckets.project;
      const maxBytes = parsed.data.mime_type.startsWith("video/")
        ? 100 * 1024 * 1024
        : 20 * 1024 * 1024;
      const verification = await verifyAdminUpload(
        parsed.data.file_path,
        bucket,
        ownerPrefix,
        ["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"],
        maxBytes,
      );
      if (!verification.valid) {
        return {
          error: verification.reason === "unavailable"
            ? "Project media storage could not be verified."
            : "Upload a valid project media file before saving.",
          status: verification.reason === "unavailable" ? 503 : 400,
        };
      }
      const values = {
        ...parsed.data,
        project_id: parsed.data.project_id ?? null,
        content_page_id: parsed.data.content_page_id ?? null,
        storage_bucket: bucket,
      };
      const result = id
        ? await supabase.from("project_media").update(values).eq("id", id).select("id").maybeSingle()
        : await supabase.from("project_media").insert(values).select("id").single();
      return result.error
        ? { error: result.error.message, status: 400 }
        : result.data ? { error: null, status: 200 } : { error: "The project media was not found.", status: 404 };
    }
  }
}

async function getFilesToRemove(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  resource: AdminResource,
  id: string,
) {
  if (resource === "skill-categories") {
    const { data: skills, error: skillsError } = await supabase
      .from("skills")
      .select("id")
      .eq("category_id", id);
    if (skillsError) return { files: null, error: skillsError };
    const skillIds = skills.map((skill) => skill.id);
    if (!skillIds.length) return { files: [], error: null };
    const { data: pages, error: pagesError } = await supabase
      .from("content_pages")
      .select("id")
      .eq("content_type", "skill")
      .in("skill_id", skillIds);
    if (pagesError) return { files: null, error: pagesError };
    const pageIds = pages.map((page) => page.id);
    if (!pageIds.length) return { files: [], error: null };
    const { data: media, error: mediaError } = await supabase
      .from("project_media")
      .select("file_path, storage_bucket")
      .in("content_page_id", pageIds);
    return mediaError
      ? { files: null, error: mediaError }
      : {
          files: media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
          error: null,
        };
  }
  if (resource === "experience" || resource === "skills" || resource === "certificates") {
    const contentType = resource === "experience" ? "experience"
      : resource === "skills" ? "skill" : "certificate";
    const ownerColumn = contentType === "experience" ? "experience_id"
      : contentType === "skill" ? "skill_id" : "certificate_id";
    const { data: page, error: pageError } = await supabase
      .from("content_pages")
      .select("id")
      .eq("content_type", contentType)
      .eq(ownerColumn, id)
      .maybeSingle();
    if (pageError) return { files: null, error: pageError };
    const pageMedia = page
      ? await supabase.from("project_media")
          .select("file_path, storage_bucket")
          .eq("content_page_id", page.id)
      : { data: [], error: null };
    if (pageMedia.error) return { files: null, error: pageMedia.error };
    const files: { path: string; bucket: StorageBucket }[] = (pageMedia.data ?? []).map((item) => ({
      path: item.file_path,
      bucket: item.storage_bucket,
    }));
    if (resource === "certificates") {
      const { data: certificate, error } = await supabase
        .from("certificates")
        .select("file_path, storage_bucket")
        .eq("id", id)
        .maybeSingle();
      if (error) return { files: null, error };
      if (certificate?.file_path) {
        files.push({ path: certificate.file_path, bucket: certificate.storage_bucket });
      }
    }
    return { files, error: null };
  }
  if (resource === "project-media") {
    const { data, error } = await supabase.from("project_media").select("file_path, storage_bucket").eq("id", id).maybeSingle();
    return error ? { files: null, error } : {
      files: data?.file_path ? [{ path: data.file_path, bucket: data.storage_bucket }] : [],
      error: null,
    };
  }
  if (resource === "projects") {
    const { data, error } = await supabase.from("project_media")
      .select("file_path, storage_bucket").eq("project_id", id);
    return error ? { files: null, error } : {
      files: data.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
      error: null,
    };
  }
  return { files: [], error: null };
}

async function deleteResource(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  resource: AdminResource,
  id: string,
) {
  const fileResult = await getFilesToRemove(supabase, resource, id);
  if (fileResult.error) {
    return { error: "Could not verify files attached to this record.", status: 503 };
  }

  if (resource === "project-media") {
    const { data: media, error: mediaError } = await supabase
      .from("project_media")
      .select("project_id, content_page_id")
      .eq("id", id)
      .maybeSingle();
    if (mediaError) return { error: "Could not verify content media references.", status: 503 };
    if (media) {
      const blockQuery = supabase
        .from("project_blocks")
        .select("type, content");
      const { data: blocks, error: blocksError } = media.project_id
        ? await blockQuery.eq("project_id", media.project_id)
        : await blockQuery.eq("content_page_id", media.content_page_id ?? "");
      if (blocksError) {
        return { error: "Could not verify content block media references.", status: 503 };
      }
      const isReferenced = blocks.some((block) => {
        if (
          (block.type === "image" || block.type === "video" || block.type === "document") &&
          "media_id" in block.content
        ) {
          return block.content.media_id === id;
        }
        return block.type === "gallery" &&
          "media_ids" in block.content &&
          block.content.media_ids.includes(id);
      });
      if (isReferenced) {
        return { error: "Remove this media from its content blocks before deleting it.", status: 409 };
      }
    }
  }

  switch (resource) {
    case "experience": {
      const { data, error } = await supabase.from("experiences").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The experience record could not be deleted.", status: 503 };
      if (!data) return { error: "The experience record was not found.", status: 404 };
      break;
    }
    case "skill-categories": {
      const { data, error } = await supabase.from("skill_categories").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The skill category could not be deleted.", status: 503 };
      if (!data) return { error: "The skill category was not found.", status: 404 };
      break;
    }
    case "skills": {
      const { data, error } = await supabase.from("skills").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The skill could not be deleted.", status: 503 };
      if (!data) return { error: "The skill was not found.", status: 404 };
      break;
    }
    case "certificates": {
      const { data, error } = await supabase.from("certificates").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The certificate could not be deleted.", status: 503 };
      if (!data) return { error: "The certificate was not found.", status: 404 };
      break;
    }
    case "projects": {
      const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The project could not be deleted.", status: 503 };
      if (!data) return { error: "The project was not found.", status: 404 };
      break;
    }
    case "project-blocks": {
      const { data, error } = await supabase.from("project_blocks").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The project block could not be deleted.", status: 503 };
      if (!data) return { error: "The project block was not found.", status: 404 };
      break;
    }
    case "project-media": {
      const { data, error } = await supabase.from("project_media").delete().eq("id", id).select("id").maybeSingle();
      if (error) return { error: "The project media could not be deleted.", status: 503 };
      if (!data) return { error: "The project media was not found.", status: 404 };
      break;
    }
  }

  if (fileResult.files?.length) {
    const admin = createSupabaseAdminClient();
    if (!admin) return { error: "The record was deleted, but file cleanup is not configured.", status: 503 };
    const filesByBucket = new Map<string, string[]>();
    for (const file of fileResult.files) {
      const paths = filesByBucket.get(file.bucket) ?? [];
      paths.push(file.path);
      filesByBucket.set(file.bucket, paths);
    }
    for (const [bucket, paths] of filesByBucket) {
      const { error } = await admin.storage.from(bucket).remove(paths);
      if (error) {
        console.error(`[admin] file cleanup failed (${error.name}): ${error.message}`);
        return { error: "The record was deleted, but one or more files could not be removed.", status: 503 };
      }
    }
  }
  return { error: null, status: 200 };
}

export async function POST(request: NextRequest, context: RouteContext) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;
  if (!(await getPortfolioAdmin())) {
    return NextResponse.json({ message: "Administrator access is required." }, { status: 401 });
  }

  const { resource: resourceName } = await context.params;
  if (!isAdminResource(resourceName)) {
    return NextResponse.json({ message: "This content type is not supported." }, { status: 404 });
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ message: "Database access is not configured." }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Submit a valid content request." }, { status: 400 });
  }
  const requestSchema = z.object({
    action: z.enum(["save", "delete"]),
    id: z.union([z.literal(""), z.uuid()]).optional().default(""),
    data: z.unknown().optional(),
  });
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Submit a valid content request." }, { status: 400 });
  }

  const id = parsed.data.id || null;
  if (parsed.data.action === "delete") {
    if (!id) return NextResponse.json({ message: "A record id is required." }, { status: 400 });
    if (resourceName === "content-pages") {
      return NextResponse.json({
        message: "Delete the associated content record to remove its detail page.",
      }, { status: 400 });
    }
    const result = await deleteResource(supabase, resourceName, id);
    return result.error
      ? NextResponse.json({ message: result.error }, { status: result.status })
      : NextResponse.json({ message: "Record deleted." });
  }

  const result = await saveResource(supabase, resourceName, id, parsed.data.data);
  return result.error
    ? NextResponse.json({ message: result.error }, { status: result.status })
    : NextResponse.json({
        message: "Record saved.",
        ...("recordId" in result ? { id: result.recordId } : {}),
        ...("recordSlug" in result ? { slug: result.recordSlug } : {}),
      });
}
