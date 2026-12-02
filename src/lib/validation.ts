import { z } from "zod";

const optionalText = z.string().trim().max(5000).optional().default("");
const optionalDate = z.union([z.literal(""), z.iso.date()]).optional().transform((value) => value || null);
const statusSchema = z.enum(["draft", "published"]);

export const contactSubmissionSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.union([z.literal(""), z.email().max(254)]).optional().default(""),
    phone: z.union([z.literal(""), z.string().regex(/^\+[1-9]\d{6,14}$/)]).optional().default(""),
    subject: z.string().trim().min(3).max(160),
    message: z.string().trim().min(15).max(5000),
    idempotencyKey: z.uuid(),
    website: z.string().max(200).optional().default(""),
  })
  .refine((value) => Boolean(value.email || value.phone), {
    message: "Add an email address or an international phone number.",
    path: ["email"],
  });

export const experienceSchema = z
  .object({
    company_name: z.string().trim().min(2).max(180),
    job_title: z.string().trim().min(2).max(160),
    start_date: z.iso.date(),
    end_date: optionalDate,
    is_current: z.boolean(),
    description: z.string().trim().min(10).max(5000),
    achievements: z.array(z.string().trim().min(1).max(300)).max(30),
    sort_order: z.number().int().min(0).max(10000),
    status: statusSchema,
  })
  .refine((value) => !value.is_current || value.end_date === null, {
    message: "A current role cannot have an end date.",
    path: ["end_date"],
  })
  .refine(
    (value) => value.end_date === null || value.end_date >= value.start_date,
    { message: "End date must be on or after the start date.", path: ["end_date"] },
  );

export const skillCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optionalText,
  sort_order: z.number().int().min(0).max(10000),
});

export const skillSchema = z.object({
  category_id: z.uuid(),
  name: z.string().trim().min(2).max(120),
  description: optionalText,
  sort_order: z.number().int().min(0).max(10000),
  status: statusSchema,
});

export const certificateSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    issuer: z.string().trim().min(2).max(180),
    issue_date: optionalDate,
    expiry_date: optionalDate,
    description: optionalText,
    file_path: z.union([z.literal(""), z.string().min(1).max(500)]).optional().default(""),
    file_name: z.union([z.literal(""), z.string().min(1).max(255)]).optional().default(""),
    status: statusSchema,
  })
  .refine(
    (value) =>
      value.issue_date === null ||
      value.expiry_date === null ||
      value.expiry_date >= value.issue_date,
    { message: "Expiry date must be on or after the issue date.", path: ["expiry_date"] },
  );

export const projectSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().min(10).max(5000),
    category: z.string().trim().max(120),
    start_date: optionalDate,
    end_date: optionalDate,
    cover_media_id: z.union([z.literal(""), z.uuid()]).optional().default(""),
    status: statusSchema,
  })
  .refine(
    (value) =>
      value.start_date === null ||
      value.end_date === null ||
      value.end_date >= value.start_date,
    { message: "End date must be on or after the start date.", path: ["end_date"] },
  );

export const projectMediaSchema = z.object({
  project_id: z.uuid().nullable().optional(),
  content_page_id: z.uuid().nullable().optional(),
  media_type: z.enum(["image", "video", "document"]),
  file_path: z.string().min(1).max(500),
  file_name: z.string().min(1).max(255),
  mime_type: z.string().min(1).max(120),
  caption: optionalText,
  sort_order: z.number().int().min(0).max(10000),
}).refine(
  (value) => Boolean(value.project_id) !== Boolean(value.content_page_id),
  "Media must belong to exactly one project or content page.",
);

const projectBlockText = z.string()
  .trim()
  .max(12000)
  .refine((value) => !/<\/?[a-z][^>]*>/i.test(value), "HTML markup is not allowed.");
const projectBlockShortText = z.string()
  .trim()
  .max(500)
  .refine((value) => !/<\/?[a-z][^>]*>/i.test(value), "HTML markup is not allowed.");
const projectBlockHeading = z.string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => !/<\/?[a-z][^>]*>/i.test(value), "HTML markup is not allowed.");
const projectBlockIdList = z.array(z.uuid())
  .min(1)
  .max(24)
  .refine((ids) => new Set(ids).size === ids.length, "A media item can only appear once in a gallery.");

export const projectBlockSchema = z.discriminatedUnion("type", [
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("text"),
    content: z.object({
      heading: projectBlockHeading.optional(),
      body: projectBlockText.min(1),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("image"),
    content: z.object({
      media_id: z.uuid(),
      alt_text: projectBlockShortText.min(1),
      caption: projectBlockShortText.optional(),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("gallery"),
    content: z.object({
      media_ids: projectBlockIdList,
      caption: projectBlockShortText.optional(),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("video"),
    content: z.object({
      media_id: z.uuid(),
      caption: projectBlockShortText.optional(),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("specifications"),
    content: z.object({
      items: z.array(z.object({
        label: projectBlockHeading,
        value: projectBlockShortText.min(1),
      }).strict()).min(1).max(40),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("document"),
    content: z.object({
      media_id: z.uuid(),
      title: projectBlockHeading,
      description: projectBlockShortText.optional(),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("highlight"),
    content: z.object({
      heading: projectBlockHeading.optional(),
      body: projectBlockText.min(1),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
  z.object({
    project_id: z.uuid().nullable().optional(),
    content_page_id: z.uuid().nullable().optional(),
    type: z.literal("divider"),
    content: z.object({
      variant: z.enum(["line", "space"]),
    }).strict(),
    sort_order: z.number().int().min(0).max(10000),
  }).strict(),
]).refine(
  (value) => Boolean(value.project_id) !== Boolean(value.content_page_id),
  "A block must belong to exactly one project or content page.",
);

const flexibleDetailPageSchema = z.object({
  content_type: z.enum(["experience", "skill", "certificate"]),
  record_id: z.uuid(),
  title: z.string().trim().min(2).max(200),
  slug: z.union([
    z.literal(""),
    z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  ]).optional().default(""),
  summary: z.string().trim().max(500),
  cover_media_id: z.union([z.literal(""), z.uuid()]).optional().default(""),
}).strict();

const aboutPageSchema = z.object({
  content_type: z.literal("about"),
  title: z.string().trim().max(200),
  summary: z.string().trim().max(500),
  status: statusSchema,
  cover_media_id: z.union([z.literal(""), z.uuid()]).optional().default(""),
}).strict().refine(
  (value) => value.status !== "published" || value.title.length >= 2,
  { message: "Add a personal name or heading before publishing the About page.", path: ["title"] },
);

export const contentPageSchema = z.discriminatedUnion("content_type", [
  flexibleDetailPageSchema,
  aboutPageSchema,
]);

export const adminResourceSchema = {
  experience: experienceSchema,
  "skill-categories": skillCategorySchema,
  skills: skillSchema,
  certificates: certificateSchema,
  projects: projectSchema,
  "project-blocks": projectBlockSchema,
  "project-media": projectMediaSchema,
  "content-pages": contentPageSchema,
} as const;

export type AdminResource = keyof typeof adminResourceSchema;
