export type ContentStatus = "draft" | "published";
export type MediaType = "image" | "video" | "document";

export type Experience = {
  id: string;
  company_name: string;
  job_title: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
  achievements: string[];
  sort_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
};

export type SkillCategory = {
  id: string;
  name: string;
  description: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type Skill = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  sort_order: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
};

export type Certificate = {
  id: string;
  title: string;
  issuer: string;
  issue_date: string | null;
  expiry_date: string | null;
  description: string;
  file_path: string | null;
  file_name: string | null;
  storage_bucket: "certificates" | "portfolio-private";
  status: ContentStatus;
  created_at: string;
  updated_at: string;
};

export type Project = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  start_date: string | null;
  end_date: string | null;
  cover_media_id: string | null;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
};

export type ContentPageType = "experience" | "skill" | "certificate" | "about";
export type FlexibleDetailContentType = Exclude<ContentPageType, "about">;
export type ContentPage = {
  id: string;
  content_type: ContentPageType;
  experience_id: string | null;
  skill_id: string | null;
  certificate_id: string | null;
  slug: string;
  title: string;
  summary: string;
  status: ContentStatus;
  cover_media_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectBlockType =
  | "text"
  | "image"
  | "gallery"
  | "video"
  | "specifications"
  | "document"
  | "highlight"
  | "divider";

type ProjectBlockRow<Type extends ProjectBlockType, Content> = {
  id: string;
  project_id: string | null;
  content_page_id: string | null;
  type: Type;
  content: Content;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ProjectBlock =
  | ProjectBlockRow<"text", { heading?: string; body: string }>
  | ProjectBlockRow<"image", { media_id: string; alt_text: string; caption?: string }>
  | ProjectBlockRow<"gallery", { media_ids: string[]; caption?: string }>
  | ProjectBlockRow<"video", { media_id: string; caption?: string }>
  | ProjectBlockRow<"specifications", { items: { label: string; value: string }[] }>
  | ProjectBlockRow<"document", { media_id: string; title: string; description?: string }>
  | ProjectBlockRow<"highlight", { heading?: string; body: string }>
  | ProjectBlockRow<"divider", { variant: "line" | "space" }>;

type ProjectBlockInsert = {
  project_id: string | null;
  content_page_id: string | null;
  type: ProjectBlockType;
  content: ProjectBlock["content"];
  sort_order: number;
};

export type ProjectMedia = {
  id: string;
  project_id: string | null;
  content_page_id: string | null;
  media_type: MediaType;
  file_path: string;
  storage_bucket: "project-media" | "portfolio-private";
  file_name: string;
  mime_type: string;
  caption: string;
  sort_order: number;
  created_at: string;
};

export type ContactSubmission = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  subject: string;
  message: string;
  idempotency_key: string;
  ip_hash: string;
  is_read: boolean;
  created_at: string;
};

export type SiteSettings = {
  id: "site";
  site_title: string;
  site_description: string;
  resume_file_path: string | null;
  resume_file_name: string | null;
  resume_mime_type: string | null;
  resume_is_public: boolean;
  resume_bucket: "resumes" | "portfolio-private";
  updated_at: string;
};

export type SiteAsset = {
  asset_key: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  is_public: boolean;
  updated_at: string;
};

export type Profile = {
  id: string;
  display_name: string;
  role: "user" | "admin";
  created_at: string;
  updated_at: string;
};

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<Profile, Omit<Profile, "created_at" | "updated_at">>;
      experiences: Table<Experience, Omit<Experience, "id" | "created_at" | "updated_at">>;
      skill_categories: Table<SkillCategory, Omit<SkillCategory, "id" | "created_at" | "updated_at">>;
      skills: Table<Skill, Omit<Skill, "id" | "created_at" | "updated_at">>;
      certificates: Table<Certificate, Omit<Certificate, "id" | "created_at" | "updated_at">>;
      content_pages: Table<
        ContentPage,
        Omit<ContentPage, "id" | "created_at" | "updated_at" | "title" | "status"> & {
          title?: string;
          status?: ContentStatus;
        }
      >;
      projects: Table<
        Project,
        Omit<Project, "id" | "created_at" | "updated_at" | "slug"> & { slug?: string }
      >;
      project_blocks: Table<
        ProjectBlock,
        ProjectBlockInsert
      >;
      project_media: Table<
        ProjectMedia,
        Omit<ProjectMedia, "id" | "created_at" | "content_page_id"> & {
          content_page_id?: string | null;
        }
      >;
      contact_submissions: Table<ContactSubmission, Omit<ContactSubmission, "id" | "created_at">>;
      site_settings: Table<SiteSettings, Omit<SiteSettings, "updated_at">>;
      contact_rate_limits: Table<
        { ip_hash: string; window_started_at: string; request_count: number },
        { ip_hash: string; window_started_at?: string; request_count?: number }
      >;
      site_assets: Table<SiteAsset, Omit<SiteAsset, "updated_at">>;
    };
    Views: Record<string, never>;
    Functions: {
      consume_contact_rate_limit: {
        Args: { p_ip_hash: string; p_idempotency_key: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
