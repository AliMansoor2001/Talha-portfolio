import { Suspense } from "react";
import { connection } from "next/server";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { requirePortfolioAdminSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Certificate,
  ContactSubmission,
  ContentPage,
  Experience,
  Project,
  ProjectBlock,
  Skill,
  SkillCategory,
  SiteSettings,
} from "@/lib/database.types";
import { getSignedProjectMedia, type PublicProjectMedia } from "@/lib/public-data";

export type AdminProjectMedia = PublicProjectMedia;
export type AdminInitialData = {
  experiences: Experience[];
  skillCategories: SkillCategory[];
  skills: Skill[];
  certificates: Certificate[];
  projects: Project[];
  projectMedia: AdminProjectMedia[];
  projectBlocks: ProjectBlock[];
  contentPages: ContentPage[];
  messages: ContactSubmission[];
  settings: SiteSettings;
};

function AdminLoading() {
  return <main className="admin-page"><p className="admin-loading">Verifying administrator session…</p></main>;
}

async function AdminContent() {
  await connection();
  const { expiresAt } = await requirePortfolioAdminSession();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <main className="admin-page"><p className="admin-feedback admin-feedback--error">Supabase is not configured.</p></main>;
  }

  const [
    { data: experiences, error: experienceError },
    { data: skillCategories, error: categoryError },
    { data: skills, error: skillError },
    { data: certificates, error: certificateError },
    { data: projects, error: projectError },
    { data: projectMedia, error: mediaError },
    { data: projectBlocks, error: projectBlocksError },
    { data: contentPages, error: contentPagesError },
    { data: messages, error: messageError },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    supabase.from("experiences").select("*").order("sort_order"),
    supabase.from("skill_categories").select("*").order("sort_order"),
    supabase.from("skills").select("*").order("sort_order"),
    supabase.from("certificates").select("*").order("created_at", { ascending: false }),
    supabase.from("projects").select("*").order("created_at", { ascending: false }),
    supabase.from("project_media").select("*").order("sort_order"),
    supabase.from("project_blocks").select("*").order("project_id").order("sort_order"),
    supabase.from("content_pages").select("*").order("created_at", { ascending: false }),
    supabase.from("contact_submissions").select("*").order("created_at", { ascending: false }),
    supabase.from("site_settings").select("*").eq("id", "site").single(),
  ]);
  const errors = [
    experienceError, categoryError, skillError, certificateError,
    projectError, mediaError, projectBlocksError, contentPagesError, messageError, settingsError,
  ].filter((error) => error !== null);
  if (errors.length) {
    errors.forEach((error) => {
      if (error) console.error(`[admin] dashboard query failed (${error.code}): ${error.message}`);
    });
    return (
      <main className="admin-page">
        <p className="admin-feedback admin-feedback--error">
          Some dashboard data could not be loaded. Verify that the portfolio migration has been applied.
        </p>
      </main>
    );
  }
  if (!experiences || !skillCategories || !skills || !certificates || !projects || !projectMedia || !projectBlocks || !contentPages || !messages || !settings) {
    return (
      <main className="admin-page">
        <p className="admin-feedback admin-feedback--error">
          The database returned an incomplete dashboard response. Please reload or check the migration.
        </p>
      </main>
    );
  }

  const projectMediaWithUrls = await getSignedProjectMedia(projectMedia);
  if (!projectMediaWithUrls) {
    return (
      <main className="admin-page">
        <p className="admin-feedback admin-feedback--error">
          Project media previews could not be signed. Verify the server-side Supabase storage configuration.
        </p>
      </main>
    );
  }

  return (
    <AdminDashboard
      sessionExpiresAt={expiresAt}
      initialData={{
        experiences,
        skillCategories,
        skills,
        certificates,
        projects,
        projectMedia: projectMediaWithUrls,
        projectBlocks,
        contentPages,
        messages,
        settings,
      }}
    />
  );
}

export default function AdminPage() {
  return <Suspense fallback={<AdminLoading />}><AdminContent /></Suspense>;
}
