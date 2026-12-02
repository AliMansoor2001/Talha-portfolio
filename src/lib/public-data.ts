import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import type {
  Certificate,
  ContentPage,
  FlexibleDetailContentType,
  Experience,
  Project,
  ProjectBlock,
  ProjectMedia,
  Skill,
  SkillCategory,
} from "@/lib/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { StorageBucket } from "@/lib/storage-buckets";

export type PublicRead<T> =
  | { status: "ready"; data: T[] }
  | { status: "unconfigured" }
  | { status: "error" };

export type PublicProjectMedia = ProjectMedia & { url: string | null };
export type PublicProject = Project & { media: PublicProjectMedia[] };
export type PublicProjectDetail = PublicProject & { blocks: ProjectBlock[] };
export type PublicCertificate = Certificate & { url: string | null };
export type PublicFlexibleItem =
  | Experience
  | (Skill & { category: SkillCategory | null })
  | PublicCertificate;
export type PublicFlexiblePage = {
  page: ContentPage;
  item: PublicFlexibleItem;
  media: PublicProjectMedia[];
  blocks: ProjectBlock[];
};
export type PublicAboutPage = {
  page: ContentPage;
  media: PublicProjectMedia[];
  blocks: ProjectBlock[];
};

function logReadError(resource: string, error: { code?: string; message: string }) {
  console.error(`[portfolio] ${resource} query failed (${error.code ?? "unknown"}): ${error.message}`);
}

async function signAssets(
  assets: { path: string; bucket: StorageBucket }[],
  resource: string,
) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    console.error(`[portfolio] ${resource} assets require server-side Supabase service configuration.`);
    return null;
  }

  const entries = await Promise.all(
    assets.map(async ({ path, bucket }) => {
      const { data, error } = await admin.storage
        .from(bucket)
        .createSignedUrl(path, 60 * 60);
      if (error) {
        logReadError(`${resource} asset signing`, error);
        return [path, null] as const;
      }
      return [path, data.signedUrl] as const;
    }),
  );

  return new Map(entries);
}

export async function getSignedProjectMedia(media: ProjectMedia[]): Promise<PublicProjectMedia[] | null> {
  const signedUrls = media.length
    ? await signAssets(
        media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
        "project media preview",
      )
    : new Map<string, string | null>();
  if (media.length && !signedUrls) return null;

  return media.map((item) => ({
    ...item,
    url: signedUrls?.get(item.file_path) ?? null,
  }));
}

export async function getPublishedExperiences(): Promise<PublicRead<Experience>> {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const { data, error } = await supabase
    .from("experiences")
    .select("*")
    .eq("status", "published")
    .order("sort_order")
    .order("start_date", { ascending: false });

  if (error) {
    logReadError("experiences", error);
    return { status: "error" };
  }
  return { status: "ready", data };
}

export async function getPublishedSkillGroups(): Promise<
  | { status: "ready"; data: { category: SkillCategory; skills: Skill[] }[] }
  | { status: "unconfigured" }
  | { status: "error" }
> {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const [{ data: categories, error: categoriesError }, { data: skills, error: skillsError }] =
    await Promise.all([
      supabase.from("skill_categories").select("*").order("sort_order"),
      supabase.from("skills").select("*").eq("status", "published").order("sort_order"),
    ]);

  if (categoriesError || skillsError) {
    if (categoriesError) logReadError("skill categories", categoriesError);
    if (skillsError) logReadError("skills", skillsError);
    return { status: "error" };
  }

  const skillsByCategory = new Map<string, Skill[]>();
  for (const skill of skills) {
    const categorySkills = skillsByCategory.get(skill.category_id) ?? [];
    categorySkills.push(skill);
    skillsByCategory.set(skill.category_id, categorySkills);
  }

  return {
    status: "ready",
    data: categories
      .map((category) => ({
        category,
        skills: skillsByCategory.get(category.id) ?? [],
      }))
      .filter(({ skills: categorySkills }) => categorySkills.length > 0),
  };
}

export async function getPublishedCertificates(): Promise<PublicRead<PublicCertificate>> {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const { data, error } = await supabase
    .from("certificates")
    .select("*")
    .eq("status", "published")
    .order("issue_date", { ascending: false, nullsFirst: false });

  if (error) {
    logReadError("certificates", error);
    return { status: "error" };
  }

  const assets = data.flatMap((certificate) => certificate.file_path
    ? [{ path: certificate.file_path, bucket: certificate.storage_bucket }]
    : []);
  const signedUrls = assets.length ? await signAssets(assets, "certificates") : new Map<string, string | null>();
  if (assets.length && !signedUrls) return { status: "error" };
  return {
    status: "ready",
    data: data.map((certificate) => ({
      ...certificate,
      url: certificate.file_path ? signedUrls?.get(certificate.file_path) ?? null : null,
    })),
  };
}

export async function getPublishedProjects(): Promise<PublicRead<PublicProject>> {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const { data: projects, error: projectsError } = await supabase
    .from("projects")
    .select("*")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (projectsError) {
    logReadError("projects", projectsError);
    return { status: "error" };
  }
  if (!projects.length) return { status: "ready", data: [] };

  const { data: media, error: mediaError } = await supabase
    .from("project_media")
    .select("*")
    .in("project_id", projects.map((project) => project.id))
    .order("sort_order");

  if (mediaError) {
    logReadError("project media", mediaError);
    return { status: "error" };
  }

  const signedUrls = media.length
    ? await signAssets(media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })), "project media")
    : new Map<string, string | null>();
  if (media.length && !signedUrls) return { status: "error" };
  const mediaByProject = new Map<string, PublicProjectMedia[]>();

  for (const item of media) {
    if (!item.project_id) continue;
    const projectMedia = mediaByProject.get(item.project_id) ?? [];
    projectMedia.push({
      ...item,
      url: signedUrls?.get(item.file_path) ?? null,
    });
    mediaByProject.set(item.project_id, projectMedia);
  }

  return {
    status: "ready",
    data: projects.map((project) => ({
      ...project,
      media: mediaByProject.get(project.id) ?? [],
    })),
  };
}

export const getPublishedProjectBySlug = cache(async (
  slug: string,
): Promise<
  | { status: "ready"; data: PublicProjectDetail | null }
  | { status: "unconfigured" }
  | { status: "error" }
> => {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (projectError) {
    logReadError("project detail", projectError);
    return { status: "error" };
  }
  if (!project) return { status: "ready", data: null };

  const [
    { data: media, error: mediaError },
    { data: blocks, error: blocksError },
  ] = await Promise.all([
    supabase
      .from("project_media")
      .select("*")
      .eq("project_id", project.id)
      .order("sort_order")
      .order("id"),
    supabase
      .from("project_blocks")
      .select("*")
      .eq("project_id", project.id)
      .order("sort_order")
      .order("id"),
  ]);

  if (mediaError || blocksError) {
    if (mediaError) logReadError("project detail media", mediaError);
    if (blocksError) logReadError("project detail blocks", blocksError);
    return { status: "error" };
  }

  const signedUrls = media.length
    ? await signAssets(
        media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
        "project detail media",
      )
    : new Map<string, string | null>();
  if (media.length && !signedUrls) return { status: "error" };

  return {
    status: "ready",
    data: {
      ...project,
      media: media.map((item) => ({
        ...item,
        url: signedUrls?.get(item.file_path) ?? null,
      })),
      blocks,
    },
  };
});

async function readFlexiblePages(contentType: FlexibleDetailContentType, slug?: string) {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" as const };

  let pageQuery = supabase
    .from("content_pages")
    .select("*")
    .eq("content_type", contentType);
  if (slug) pageQuery = pageQuery.eq("slug", slug);
  const { data: pages, error: pageError } = await pageQuery.order("created_at", { ascending: false });
  if (pageError) {
    logReadError(`${contentType} detail pages`, pageError);
    return { status: "error" as const };
  }
  if (!pages.length) return { status: "ready" as const, data: [] as PublicFlexiblePage[] };

  const pageIds = pages.map((page) => page.id);
  const experienceIds = pages.flatMap((page) => page.experience_id ? [page.experience_id] : []);
  const skillIds = pages.flatMap((page) => page.skill_id ? [page.skill_id] : []);
  const certificateIds = pages.flatMap((page) => page.certificate_id ? [page.certificate_id] : []);
  const [
    { data: experiences, error: experienceError },
    { data: skills, error: skillError },
    { data: certificates, error: certificateError },
    { data: media, error: mediaError },
    { data: blocks, error: blocksError },
  ] = await Promise.all([
    experienceIds.length
      ? supabase.from("experiences").select("*").in("id", experienceIds)
      : Promise.resolve({ data: [], error: null }),
    skillIds.length
      ? supabase.from("skills").select("*").in("id", skillIds)
      : Promise.resolve({ data: [], error: null }),
    certificateIds.length
      ? supabase.from("certificates").select("*").in("id", certificateIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("project_media").select("*").in("content_page_id", pageIds).order("sort_order").order("id"),
    supabase.from("project_blocks").select("*").in("content_page_id", pageIds).order("sort_order").order("id"),
  ]);
  if (experienceError || skillError || certificateError || mediaError || blocksError) {
    if (experienceError) logReadError("flexible experience records", experienceError);
    if (skillError) logReadError("flexible skill records", skillError);
    if (certificateError) logReadError("flexible certificate records", certificateError);
    if (mediaError) logReadError("flexible content media", mediaError);
    if (blocksError) logReadError("flexible content blocks", blocksError);
    return { status: "error" as const };
  }

  const categoryIds = [...new Set(skills.map((skill) => skill.category_id))];
  const categoryResult = categoryIds.length
    ? await supabase.from("skill_categories").select("*").in("id", categoryIds)
    : { data: [], error: null };
  if (categoryResult.error) {
    logReadError("flexible skill categories", categoryResult.error);
    return { status: "error" as const };
  }

  const assets = [
    ...media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
    ...certificates.flatMap((certificate) => certificate.file_path
      ? [{ path: certificate.file_path, bucket: certificate.storage_bucket }]
      : []),
  ];
  const signedUrls = assets.length
    ? await signAssets(assets, `${contentType} page media`)
    : new Map<string, string | null>();
  if (assets.length && !signedUrls) return { status: "error" as const };

  const experienceById = new Map(experiences.map((item) => [item.id, item]));
  const skillById = new Map(skills.map((item) => [item.id, item]));
  const certificateById = new Map(certificates.map((item) => [item.id, item]));
  const categoryById = new Map(categoryResult.data.map((item) => [item.id, item]));
  const mediaByPage = new Map<string, PublicProjectMedia[]>();
  for (const item of media) {
    if (!item.content_page_id) continue;
    const pageMedia = mediaByPage.get(item.content_page_id) ?? [];
    pageMedia.push({ ...item, url: signedUrls?.get(item.file_path) ?? null });
    mediaByPage.set(item.content_page_id, pageMedia);
  }
  const blocksByPage = new Map<string, ProjectBlock[]>();
  for (const block of blocks) {
    if (!block.content_page_id) continue;
    const pageBlocks = blocksByPage.get(block.content_page_id) ?? [];
    pageBlocks.push(block);
    blocksByPage.set(block.content_page_id, pageBlocks);
  }

  const data: PublicFlexiblePage[] = [];
  for (const page of pages) {
    let item: PublicFlexibleItem | undefined;
    if (page.content_type === "experience" && page.experience_id) {
      item = experienceById.get(page.experience_id);
    } else if (page.content_type === "skill" && page.skill_id) {
      const skill = skillById.get(page.skill_id);
      if (skill) item = { ...skill, category: categoryById.get(skill.category_id) ?? null };
    } else if (page.content_type === "certificate" && page.certificate_id) {
      const certificate = certificateById.get(page.certificate_id);
      if (certificate) {
        item = {
          ...certificate,
          url: certificate.file_path ? signedUrls?.get(certificate.file_path) ?? null : null,
        };
      }
    }
    if (!item) {
      console.error(`[portfolio] ${contentType} page ${page.id} has no readable source record.`);
      return { status: "error" as const };
    }

    data.push({
      page,
      item,
      media: mediaByPage.get(page.id) ?? [],
      blocks: blocksByPage.get(page.id) ?? [],
    });
  }

  return { status: "ready" as const, data };
}

export async function getPublishedFlexiblePages(contentType: FlexibleDetailContentType) {
  return readFlexiblePages(contentType);
}

export const getPublishedFlexiblePageBySlug = cache(async (
  contentType: FlexibleDetailContentType,
  slug: string,
): Promise<
  | { status: "ready"; data: PublicFlexiblePage | null }
  | { status: "unconfigured" }
  | { status: "error" }
> => {
  const result = await readFlexiblePages(contentType, slug);
  if (result.status !== "ready") return result;
  return { status: "ready", data: result.data[0] ?? null };
});

export const getPublishedAboutPage = cache(async (): Promise<
  | { status: "ready"; data: PublicAboutPage | null }
  | { status: "unconfigured" }
  | { status: "error" }
> => {
  await connection();
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unconfigured" };

  const { data: page, error: pageError } = await supabase
    .from("content_pages")
    .select("*")
    .eq("content_type", "about")
    .eq("slug", "about")
    .eq("status", "published")
    .maybeSingle();
  if (pageError) {
    logReadError("About page", pageError);
    return { status: "error" };
  }
  if (!page) return { status: "ready", data: null };

  const [
    { data: media, error: mediaError },
    { data: blocks, error: blocksError },
  ] = await Promise.all([
    supabase
      .from("project_media")
      .select("*")
      .eq("content_page_id", page.id)
      .order("sort_order")
      .order("id"),
    supabase
      .from("project_blocks")
      .select("*")
      .eq("content_page_id", page.id)
      .order("sort_order")
      .order("id"),
  ]);
  if (mediaError || blocksError) {
    if (mediaError) logReadError("About page media", mediaError);
    if (blocksError) logReadError("About page blocks", blocksError);
    return { status: "error" };
  }

  const signedUrls = media.length
    ? await signAssets(
        media.map((item) => ({ path: item.file_path, bucket: item.storage_bucket })),
        "About page media",
      )
    : new Map<string, string | null>();
  if (media.length && !signedUrls) return { status: "error" };

  return {
    status: "ready",
    data: {
      page,
      media: media.map((item) => ({
        ...item,
        url: signedUrls?.get(item.file_path) ?? null,
      })),
      blocks,
    },
  };
});

export async function getPublicResumeUrl() {
  await connection();
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: "unconfigured" as const };

  const { data: settings, error } = await admin
    .from("site_settings")
    .select("resume_file_path, resume_bucket")
    .eq("id", "site")
    .eq("resume_is_public", true)
    .maybeSingle();

  if (error) {
    logReadError("resume", error);
    return { status: "error" as const };
  }
  if (!settings?.resume_file_path) return { status: "ready" as const, url: null };

  const { data, error: signingError } = await admin.storage
    .from(settings.resume_bucket)
    .createSignedUrl(settings.resume_file_path, 60 * 60);
  if (signingError) {
    logReadError("resume asset signing", signingError);
    return { status: "error" as const };
  }
  return { status: "ready" as const, url: data.signedUrl };
}

export async function getPublicSiteMetadata() {
  await connection();
  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const { data, error } = await admin
    .from("site_settings")
    .select("site_title, site_description")
    .eq("id", "site")
    .maybeSingle();
  if (error) {
    logReadError("site settings", error);
    return null;
  }
  return data;
}
