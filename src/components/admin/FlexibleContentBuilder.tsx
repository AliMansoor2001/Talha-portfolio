"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FileUp,
  GripVertical,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import type {
  Certificate,
  ContentPage,
  ContentPageType,
  ContentStatus,
  Experience,
  ProjectBlock,
  ProjectBlockType,
  Skill,
  SkillCategory,
} from "@/lib/database.types";
import type { AdminProjectMedia } from "@/app/admin/page";
import ProjectBlockRenderer, { ProjectMediaArchive } from "@/components/ProjectBlockRenderer";
import {
  blockData,
  createBlock,
  ProjectBlockFields,
} from "@/components/admin/ProjectBuilder";
import { getUnplacedProjectMedia } from "@/lib/project-media-presentation";
import { removeAdminUpload, uploadAdminFile } from "@/lib/admin-upload";
import {
  certificateSchema,
  contentPageSchema,
  experienceSchema,
  projectBlockSchema,
  skillSchema,
} from "@/lib/validation";

type SourceRecord = Experience | Skill | Certificate;
type PageEntry = { page: ContentPage; source: SourceRecord | undefined };
type EditorForm = {
  title: string;
  summary: string;
  slug: string;
  cover_media_id: string;
  status: ContentStatus;
  description: string;
  company_name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  achievements: string;
  sort_order: number;
  category_id: string;
  issuer: string;
  issue_date: string;
  expiry_date: string;
  file_path: string;
  file_name: string;
};
type FlexibleContentBuilderProps = {
  contentType: ContentPageType;
  experiences: Experience[];
  skills: Skill[];
  certificates: Certificate[];
  skillCategories: SkillCategory[];
  contentPages: ContentPage[];
  projectBlocks: ProjectBlock[];
  projectMedia: AdminProjectMedia[];
  onDirtyChange: (dirty: boolean) => void;
};

const blankForm: EditorForm = {
  title: "",
  summary: "",
  slug: "",
  cover_media_id: "",
  status: "draft",
  description: "",
  company_name: "",
  start_date: "",
  end_date: "",
  is_current: false,
  achievements: "",
  sort_order: 0,
  category_id: "",
  issuer: "",
  issue_date: "",
  expiry_date: "",
  file_path: "",
  file_name: "",
};

const blockTypeOptions: { value: ProjectBlockType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
  { value: "gallery", label: "Gallery" },
  { value: "video", label: "Video" },
  { value: "specifications", label: "Specifications" },
  { value: "document", label: "Document" },
  { value: "highlight", label: "Highlight" },
  { value: "divider", label: "Divider" },
];

function sourceForPage(
  page: ContentPage,
  experiences: Experience[],
  skills: Skill[],
  certificates: Certificate[],
): SourceRecord | undefined {
  if (page.content_type === "experience" && page.experience_id) {
    return experiences.find((item) => item.id === page.experience_id);
  }
  if (page.content_type === "skill" && page.skill_id) {
    return skills.find((item) => item.id === page.skill_id);
  }
  if (page.content_type === "certificate" && page.certificate_id) {
    return certificates.find((item) => item.id === page.certificate_id);
  }
  return undefined;
}

function titleForSource(record: SourceRecord) {
  if ("job_title" in record) return record.job_title;
  if ("category_id" in record) return record.name;
  return record.title;
}

function subtitleForSource(record: SourceRecord, categories: SkillCategory[]) {
  if ("job_title" in record) return record.company_name;
  if ("category_id" in record) {
    return categories.find((category) => category.id === record.category_id)?.name ?? "Skill";
  }
  return record.issuer;
}

function formForPage(page: ContentPage, record: SourceRecord): EditorForm {
  const form: EditorForm = {
    ...blankForm,
    title: titleForSource(record),
    summary: page.summary,
    slug: page.slug,
    cover_media_id: page.cover_media_id ?? "",
    status: record.status,
    description: record.description,
  };
  if ("job_title" in record) {
    form.company_name = record.company_name;
    form.start_date = record.start_date;
    form.end_date = record.end_date ?? "";
    form.is_current = record.is_current;
    form.achievements = record.achievements.join("\n");
    form.sort_order = record.sort_order;
  } else if ("category_id" in record) {
    form.category_id = record.category_id;
    form.sort_order = record.sort_order;
  } else {
    form.issuer = record.issuer;
    form.issue_date = record.issue_date ?? "";
    form.expiry_date = record.expiry_date ?? "";
    form.file_path = record.file_path ?? "";
    form.file_name = record.file_name ?? "";
  }
  return form;
}

function formForAboutPage(page: ContentPage): EditorForm {
  return {
    ...blankForm,
    title: page.title ?? "",
    summary: page.summary,
    slug: "about",
    cover_media_id: page.cover_media_id ?? "",
    status: page.status,
    description: page.summary,
  };
}

function BuilderField({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`admin-field${wide ? " admin-field--wide" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function responseMessage(body: unknown, fallback: string) {
  return body && typeof body === "object" && "message" in body &&
    typeof body.message === "string" ? body.message : fallback;
}

export default function FlexibleContentBuilder({
  contentType,
  experiences,
  skills,
  certificates,
  skillCategories,
  contentPages,
  projectBlocks,
  projectMedia,
  onDirtyChange,
}: FlexibleContentBuilderProps) {
  const router = useRouter();
  const aboutPage = contentType === "about"
    ? contentPages.find((page) => page.content_type === "about")
    : undefined;
  const initialAboutBlocks = aboutPage
    ? projectBlocks.filter((block) => block.content_page_id === aboutPage.id)
      .sort((a, b) => a.sort_order - b.sort_order)
    : [];
  const pageEntries = useMemo<PageEntry[]>(() => contentPages
    .filter((page) => page.content_type === contentType)
    .flatMap((page) => {
      const source = sourceForPage(page, experiences, skills, certificates);
      return source || page.content_type === "about" ? [{ page, source }] : [];
    }), [contentPages, contentType, experiences, skills, certificates]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(aboutPage?.id ?? null);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(aboutPage?.id ?? null);
  const [form, setForm] = useState<EditorForm>(aboutPage ? formForAboutPage(aboutPage) : blankForm);
  const [baseForm, setBaseForm] = useState<EditorForm>(aboutPage ? formForAboutPage(aboutPage) : blankForm);
  const [blocks, setBlocks] = useState<ProjectBlock[]>(initialAboutBlocks);
  const [baseBlocks, setBaseBlocks] = useState<ProjectBlock[]>(initialAboutBlocks);
  const [isCreating, setIsCreating] = useState(contentType === "about" && !aboutPage);
  const [blockType, setBlockType] = useState<ProjectBlockType>("text");
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"editor" | "preview">("editor");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [blockError, setBlockError] = useState("");
  const [message, setMessage] = useState("");

  const selectedEntry = pageEntries.find((entry) => entry.page.id === selectedPageId);
  const activeMedia = projectMedia.filter((media) => media.content_page_id === selectedPageId);
  const sortedBlocks = useMemo(
    () => [...blocks].sort((a, b) => a.sort_order - b.sort_order),
    [blocks],
  );
  const baseFormChanged = JSON.stringify(form) !== JSON.stringify(baseForm);
  const blocksChanged = JSON.stringify(sortedBlocks) !== JSON.stringify(
    [...baseBlocks].sort((a, b) => a.sort_order - b.sort_order),
  );
  const hasUnsavedChanges = baseFormChanged || blocksChanged;
  const cover = activeMedia.find((media) =>
    media.id === form.cover_media_id && media.media_type === "image" && media.url);
  const imageOptions = activeMedia.filter((media) => media.media_type === "image");
  const referencedMediaIds = useMemo(() => {
    const ids = new Set<string>();
    for (const block of [...baseBlocks, ...blocks]) {
      switch (block.type) {
        case "image":
        case "video":
        case "document":
          ids.add(block.content.media_id);
          break;
        case "gallery":
          block.content.media_ids.forEach((id) => ids.add(id));
          break;
      }
    }
    if (form.cover_media_id) ids.add(form.cover_media_id);
    const savedCoverId = contentPages.find((page) => page.id === selectedPageId)?.cover_media_id;
    if (savedCoverId) ids.add(savedCoverId);
    return [...ids];
  }, [baseBlocks, blocks, contentPages, form.cover_media_id, selectedPageId]);

  useEffect(() => onDirtyChange(hasUnsavedChanges), [hasUnsavedChanges, onDirtyChange]);
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasUnsavedChanges]);

  function mayLeaveCurrent() {
    return !hasUnsavedChanges || window.confirm("Discard your unsaved detail page or block changes?");
  }

  function openEntry(entry: PageEntry) {
    if (entry.page.id === selectedPageId || !mayLeaveCurrent()) return;
    const nextForm = entry.source
      ? formForPage(entry.page, entry.source)
      : formForAboutPage(entry.page);
    const nextBlocks = projectBlocks
      .filter((block) => block.content_page_id === entry.page.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    setSelectedRecordId(entry.source?.id ?? entry.page.id);
    setSelectedPageId(entry.page.id);
    setForm(nextForm);
    setBaseForm(nextForm);
    setBlocks(nextBlocks);
    setBaseBlocks(nextBlocks);
    setIsCreating(false);
    setError("");
    setBlockError("");
    setMessage("");
    setMobileView("editor");
  }

  function startNew() {
    if (!mayLeaveCurrent()) return;
    if (contentType === "about" && aboutPage) {
      const entry = pageEntries.find((item) => item.page.id === aboutPage.id);
      if (entry) openEntry(entry);
      return;
    }
    setSelectedRecordId(null);
    setSelectedPageId(null);
    setForm(blankForm);
    setBaseForm(blankForm);
    setBlocks([]);
    setBaseBlocks([]);
    setIsCreating(true);
    setError("");
    setBlockError("");
    setMessage("");
    setMobileView("editor");
  }

  function updateBlock(id: string, transform: (current: ProjectBlock) => ProjectBlock) {
    setBlocks((current) => current.map((block) => block.id === id ? transform(block) : block));
    setBlockError("");
  }

  function reorderBlocks(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const next = [...sortedBlocks];
    const sourceIndex = next.findIndex((block) => block.id === sourceId);
    const targetIndex = next.findIndex((block) => block.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [moved] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, moved);
    setBlocks(next.map((block, index) => ({ ...block, sort_order: index * 10 })));
  }

  function moveBlock(id: string, direction: -1 | 1) {
    const next = [...sortedBlocks];
    const index = next.findIndex((block) => block.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return;
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    setBlocks(next.map((block, order) => ({ ...block, sort_order: order * 10 })));
  }

  function addBlock() {
    if (!selectedPageId) {
      setBlockError("Save the detail page before adding content blocks.");
      return;
    }
    setBlocks((current) => [...current, createBlock(
      blockType,
      { project_id: null, content_page_id: selectedPageId },
      current.length * 10,
    )]);
    setBlockError("");
  }

  function duplicateBlock(block: ProjectBlock) {
    const index = sortedBlocks.findIndex((item) => item.id === block.id);
    const copy = {
      ...structuredClone(block),
      id: crypto.randomUUID(),
      created_at: "",
      updated_at: "",
    };
    const next = [...sortedBlocks];
    next.splice(index + 1, 0, copy);
    setBlocks(next.map((item, order) => ({ ...item, sort_order: order * 10 })));
  }

  function removeBlock(block: ProjectBlock) {
    if (!window.confirm(`Delete this ${block.type} block? Save the block changes to apply this deletion.`)) return;
    setBlocks((current) => current.filter((item) => item.id !== block.id)
      .map((item, order) => ({ ...item, sort_order: order * 10 })));
  }

  async function saveDetails(status = form.status) {
    const candidate = { ...form, status };
    if (status === "published" && blocksChanged) {
      setError("Save the content block changes before publishing this page.");
      return;
    }
    if (contentType === "about") {
      if (!selectedPageId) {
        setError("The About page has not been initialized. Apply its content-page migration first.");
        return;
      }
      const pageData = contentPageSchema.safeParse({
        content_type: "about",
        title: candidate.title,
        summary: candidate.summary,
        status,
        cover_media_id: candidate.cover_media_id,
      });
      if (!pageData.success) {
        setError(pageData.error.issues[0]?.message ?? "Check the About page fields.");
        return;
      }

      setPending(true);
      setError("");
      setBlockError("");
      setMessage("");
      try {
        const response = await fetch("/api/admin/content/content-pages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save", id: selectedPageId, data: pageData.data }),
        });
        const result: unknown = await response.json();
        if (!response.ok) throw new Error(responseMessage(result, "The About page could not be saved."));
        const savedId = result && typeof result === "object" && "id" in result &&
          typeof result.id === "string" ? result.id : selectedPageId;
        if (!savedId) throw new Error("The About page was saved but its identifier was not returned.");
        const savedForm = { ...candidate, slug: "about" };
        setSelectedPageId(savedId);
        setSelectedRecordId(savedId);
        setForm(savedForm);
        setBaseForm(savedForm);
        setIsCreating(false);
        setMessage(status === "published" ? "About page published." : "About draft saved.");
        router.refresh();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "The About page could not be saved.");
      } finally {
        setPending(false);
      }
      return;
    }

    let resource: string;
    let entityPayload: unknown;
    if (contentType === "experience") {
      resource = "experience";
      const parsed = experienceSchema.safeParse({
        company_name: candidate.company_name,
        job_title: candidate.title,
        start_date: candidate.start_date,
        end_date: candidate.end_date,
        is_current: candidate.is_current,
        description: candidate.description,
        achievements: candidate.achievements.split("\n").map((item) => item.trim()).filter(Boolean),
        sort_order: Number(candidate.sort_order),
        status,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Check the experience fields.");
        return;
      }
      entityPayload = parsed.data;
    } else if (contentType === "skill") {
      resource = "skills";
      const parsed = skillSchema.safeParse({
        category_id: candidate.category_id,
        name: candidate.title,
        description: candidate.description,
        sort_order: Number(candidate.sort_order),
        status,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Check the skill fields.");
        return;
      }
      entityPayload = parsed.data;
    } else {
      resource = "certificates";
      const existingCertificate = certificates.find((certificate) => certificate.id === selectedRecordId);
      const parsed = certificateSchema.safeParse({
        title: candidate.title,
        issuer: candidate.issuer,
        issue_date: candidate.issue_date,
        expiry_date: candidate.expiry_date,
        description: candidate.description,
        file_path: candidate.file_path,
        file_name: candidate.file_name,
        status,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Check the certificate fields.");
        return;
      }
      entityPayload = parsed.data;
      if (existingCertificate && candidate.file_path === "") {
        entityPayload = { ...parsed.data, file_path: "", file_name: "" };
      }
    }

    setPending(true);
    setError("");
    setBlockError("");
    setMessage("");
    try {
      const entityResponse = await fetch(`/api/admin/content/${resource}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", id: selectedRecordId ?? "", data: entityPayload }),
      });
      const entityResult: unknown = await entityResponse.json();
      if (!entityResponse.ok) throw new Error(responseMessage(entityResult, "The content record could not be saved."));
      const recordId = entityResult && typeof entityResult === "object" &&
        "id" in entityResult && typeof entityResult.id === "string" ? entityResult.id : selectedRecordId;
      if (!recordId) throw new Error("The content record was saved but its identifier was not returned.");
      setSelectedRecordId(recordId);
      setIsCreating(false);

      const pageData = contentPageSchema.safeParse({
        content_type: contentType,
        record_id: recordId,
        title: candidate.title,
        slug: candidate.slug,
        summary: candidate.summary,
        cover_media_id: candidate.cover_media_id,
      });
      if (!pageData.success) throw new Error(pageData.error.issues[0]?.message ?? "Check the detail page fields.");
      const pageResponse = await fetch("/api/admin/content/content-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", id: recordId, data: pageData.data }),
      });
      const pageResult: unknown = await pageResponse.json();
      if (!pageResponse.ok) throw new Error(responseMessage(pageResult, "The detail page could not be saved."));
      const savedPageId = pageResult && typeof pageResult === "object" &&
        "id" in pageResult && typeof pageResult.id === "string" ? pageResult.id : selectedPageId;
      const savedSlug = pageResult && typeof pageResult === "object" &&
        "slug" in pageResult && typeof pageResult.slug === "string" ? pageResult.slug : candidate.slug;
      if (!savedPageId) throw new Error("The detail page was saved but its identifier was not returned.");

      const savedForm = { ...candidate, slug: savedSlug };
      setSelectedRecordId(recordId);
      setSelectedPageId(savedPageId);
      setForm(savedForm);
      setBaseForm(savedForm);
      setIsCreating(false);
      setMessage(status === "published" ? "Page published." : "Draft saved.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The content page could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function saveBlocks() {
    if (!selectedPageId) {
      setBlockError("Save the detail page before saving its blocks.");
      return;
    }
    const ordered = sortedBlocks.map((block, index) => ({
      ...block,
      project_id: null,
      content_page_id: selectedPageId,
      sort_order: index * 10,
    }));
    const validated = ordered.map((block, index) => {
      const parsed = projectBlockSchema.safeParse(blockData(
        block,
        { project_id: null, content_page_id: selectedPageId },
        index * 10,
      ));
      return parsed.success
        ? { block, data: parsed.data, issue: null }
        : { block, data: null, issue: parsed.error.issues[0]?.message ?? "Check the block fields." };
    });
    const invalid = validated.find((item) => item.issue);
    if (invalid?.issue) {
      setBlockError(`${invalid.block.type}: ${invalid.issue}`);
      return;
    }

    setPending(true);
    setBlockError("");
    setMessage("");
    let baseline = [...baseBlocks];
    const currentBlocks = [...ordered];
    const retainedIds = new Set(ordered.map((block) => block.id));
    try {
      for (const removed of baseline.filter((block) => !retainedIds.has(block.id))) {
        const response = await fetch("/api/admin/content/project-blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", id: removed.id }),
        });
        const body: unknown = await response.json();
        if (!response.ok) throw new Error(responseMessage(body, "A removed block could not be deleted."));
        baseline = baseline.filter((block) => block.id !== removed.id);
        setBaseBlocks([...baseline]);
      }
      for (const [index, item] of validated.entries()) {
        const block = currentBlocks[index];
        const exists = baseline.some((saved) => saved.id === block.id);
        const response = await fetch("/api/admin/content/project-blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save",
            id: exists ? block.id : "",
            data: item.data,
          }),
        });
        const body: unknown = await response.json();
        if (!response.ok) throw new Error(responseMessage(body, `The ${block.type} block could not be saved.`));
        const savedId = body && typeof body === "object" && "id" in body &&
          typeof body.id === "string" ? body.id : exists ? block.id : null;
        if (!savedId) throw new Error("A block was saved but its identifier was not returned.");
        currentBlocks[index] = { ...block, id: savedId };
        baseline = [...baseline.filter((saved) => saved.id !== savedId && saved.id !== block.id), currentBlocks[index]];
        setBlocks([...currentBlocks]);
        setBaseBlocks([...baseline]);
      }
      setBlocks(currentBlocks);
      setBaseBlocks(currentBlocks);
      setMessage("Page content saved.");
      router.refresh();
    } catch (requestError) {
      setBlockError(requestError instanceof Error ? requestError.message : "Page content could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function deleteEntry() {
    if (contentType === "about") return;
    if (!selectedRecordId || !mayLeaveCurrent()) return;
    const title = form.title || sectionName;
    if (!window.confirm(`Delete “${title}” and its detail page? This cannot be undone.`)) return;
    const resource = contentType === "experience" ? "experience"
      : contentType === "skill" ? "skills" : "certificates";
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/content/${resource}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: selectedRecordId }),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(body, "The record could not be deleted."));
      startNew();
      setMessage("Content page deleted.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The content page could not be deleted.");
    } finally {
      setPending(false);
    }
  }

  async function uploadMedia(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!selectedPageId || !files.length) return;
    setPending(true);
    setError("");
    setMessage("");
    const uploadedPaths: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const uploaded = await uploadAdminFile(file, "content", undefined, selectedPageId);
        uploadedPaths.push(uploaded.path);
        const response = await fetch("/api/admin/content/project-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save",
            id: "",
            data: {
              content_page_id: selectedPageId,
              media_type: uploaded.mimeType.startsWith("image/") ? "image"
                : uploaded.mimeType.startsWith("video/") ? "video" : "document",
              file_path: uploaded.path,
              file_name: uploaded.fileName,
              mime_type: uploaded.mimeType,
              caption: "",
              sort_order: Math.min(activeMedia.length + index, 10000),
            },
          }),
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          const failure = responseMessage(body, `Unable to attach ${file.name}.`);
          try {
            await removeAdminUpload(uploaded.path);
          } catch (cleanupError) {
            const cleanupMessage = cleanupError instanceof Error
              ? cleanupError.message
              : "the uploaded file could not be removed";
            throw new Error(`${failure} Cleanup also failed: ${cleanupMessage}`);
          }
          throw new Error(failure);
        }
      }
      setMessage(`${files.length} file${files.length === 1 ? "" : "s"} uploaded.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The media could not be uploaded.");
      router.refresh();
    } finally {
      event.target.value = "";
      setPending(false);
    }
  }

  async function uploadCertificateAttachment(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const uploaded = await uploadAdminFile(file, "certificate");
      setForm((current) => ({
        ...current,
        file_path: uploaded.path,
        file_name: uploaded.fileName,
      }));
      setMessage("Certificate attachment uploaded. Save the record to keep the change.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The certificate attachment could not be uploaded.");
    } finally {
      event.target.value = "";
      setPending(false);
    }
  }

  async function deleteMedia(media: AdminProjectMedia) {
    if (referencedMediaIds.includes(media.id)) {
      setError("Remove this media from its blocks and cover selection before deleting it.");
      return;
    }
    if (!window.confirm(`Delete “${media.file_name}” and its stored file?`)) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/content/project-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: media.id }),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(body, "The media could not be deleted."));
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The media could not be deleted.");
    } finally {
      setPending(false);
    }
  }

  const sectionName = contentType === "about" ? "About"
    : contentType === "experience" ? "experience"
      : contentType === "skill" ? "skill" : "certificate";
  const titleLabel = contentType === "about" ? "Personal name / page heading"
    : contentType === "experience" ? "Job title"
      : contentType === "skill" ? "Skill name" : "Certificate title";
  const previewContext = contentType === "about" ? "PROFESSIONAL PROFILE"
    : contentType === "experience" ? form.company_name || "EXPERIENCE"
      : contentType === "skill"
      ? skillCategories.find((category) => category.id === form.category_id)?.name ?? "SKILL"
      : form.issuer || "CERTIFICATE";
  const selectedTitle = selectedEntry
    ? selectedEntry.source ? titleForSource(selectedEntry.source) : selectedEntry.page.title || "About page"
    : `New ${sectionName}`;
  const selectedStatus = selectedEntry?.source?.status ?? selectedEntry?.page.status;

  if (contentType === "about" && !aboutPage) {
    return (
      <section className="project-builder flexible-content-builder">
        <div className="admin-manager-heading">
          <div>
            <span className="admin-eyebrow">ABOUT / FLEXIBLE PAGE BUILDER</span>
            <h2>Professional profile</h2>
            <p>Edit the public profile, portrait and ordered About page content. Drafts remain private.</p>
          </div>
        </div>
        <p className="admin-feedback admin-feedback--error" role="status">
          The About editor is not initialized. Apply the About content-page migration after the flexible content migration.
        </p>
      </section>
    );
  }

  return (
    <section className="project-builder flexible-content-builder">
      <div className="admin-manager-heading">
        <div>
          <span className="admin-eyebrow">{sectionName.toUpperCase()} / FLEXIBLE PAGE BUILDER</span>
          <h2>{contentType === "about" ? "Professional profile"
            : contentType === "experience" ? "Experience pages"
              : contentType === "skill" ? "Skill pages" : "Certificate pages"}</h2>
          <p>{contentType === "about"
            ? "Edit the public profile, portrait and ordered About page content. Drafts remain private."
            : "Manage the existing record and compose its published detail page from ordered content blocks."}</p>
        </div>
        {contentType !== "about" && (
          <button className="admin-button" type="button" onClick={startNew} disabled={pending}>
            <Plus aria-hidden="true" size={15} /> New {sectionName}
          </button>
        )}
      </div>

      <div className="project-builder-project-list" aria-label={`${sectionName} pages`}>
        {pageEntries.length === 0 ? (
          <p className="admin-empty">{contentType === "about"
            ? "The About page is not initialized. Apply the About content-page migration before editing."
            : `No ${sectionName} records have been added.`}</p>
        ) : pageEntries.map((entry) => (
          <button
            className={`project-builder-project-choice${selectedPageId === entry.page.id ? " is-active" : ""}`}
            key={entry.page.id}
            type="button"
            disabled={pending}
            onClick={() => openEntry(entry)}
          >
            <span>{entry.source ? titleForSource(entry.source) : entry.page.title || "About page"}</span>
            <small>{entry.source
              ? `${subtitleForSource(entry.source, skillCategories)} / ${entry.source.status.toUpperCase()}`
              : `PROFESSIONAL PROFILE / ${entry.page.status.toUpperCase()}`}</small>
          </button>
        ))}
      </div>

      <div className="project-builder-view-switch" role="tablist" aria-label={`${sectionName} builder view`}>
        <button type="button" role="tab" aria-selected={mobileView === "editor"} className={mobileView === "editor" ? "active" : ""} onClick={() => setMobileView("editor")}>Editor</button>
        <button type="button" role="tab" aria-selected={mobileView === "preview"} className={mobileView === "preview" ? "active" : ""} onClick={() => setMobileView("preview")}>Live preview</button>
      </div>

      {!selectedRecordId && !isCreating ? (
        <div className="project-builder-empty">
          <span className="project-block-kicker">{sectionName.toUpperCase()} EDITOR / READY</span>
          <p>Select a record to edit or create a new {sectionName} page.</p>
        </div>
      ) : (
        <div className={`project-builder-layout project-builder-layout--${mobileView}`}>
          <div className="project-builder-pane project-builder-editor-pane">
            <form
              className="project-builder-project-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveDetails();
              }}
            >
              <div className="project-builder-pane-heading">
                <div>
                  <span className="project-block-kicker">{selectedRecordId ? "CONTENT RECORD" : "NEW RECORD / UNSAVED"}</span>
                  <h3>{selectedTitle}</h3>
                </div>
                {selectedStatus && <span className={`status-tag status-tag--${selectedStatus}`}>{selectedStatus}</span>}
              </div>

              <div className="admin-editor project-builder-project-fields">
                <BuilderField label={titleLabel}>
                  <input value={form.title} maxLength={200} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
                </BuilderField>
                {contentType === "experience" && (
                  <>
                    <BuilderField label="Company name">
                      <input value={form.company_name} maxLength={180} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, company_name: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="Start date">
                      <input type="date" value={form.start_date} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, start_date: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="End date">
                      <input type="date" value={form.end_date} disabled={pending || form.is_current} onChange={(event) => setForm((current) => ({ ...current, end_date: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="Current role">
                      <span className="admin-checkbox-wrap">
                        <input type="checkbox" checked={form.is_current} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, is_current: event.target.checked, end_date: event.target.checked ? "" : current.end_date }))} />
                        <span>Role is ongoing</span>
                      </span>
                    </BuilderField>
                    <BuilderField label="Responsibilities / achievements (one per line)" wide>
                      <textarea rows={4} value={form.achievements} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, achievements: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="Display order">
                      <input type="number" min={0} max={10000} value={form.sort_order} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, sort_order: Number(event.target.value) }))} />
                    </BuilderField>
                  </>
                )}
                {contentType === "skill" && (
                  <>
                    <BuilderField label="Skill category">
                      <select value={form.category_id} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, category_id: event.target.value }))}>
                        <option value="">Select a category…</option>
                        {skillCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </BuilderField>
                    <BuilderField label="Display order">
                      <input type="number" min={0} max={10000} value={form.sort_order} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, sort_order: Number(event.target.value) }))} />
                    </BuilderField>
                  </>
                )}
                {contentType === "certificate" && (
                  <>
                    <BuilderField label="Issuing organization">
                      <input value={form.issuer} maxLength={180} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, issuer: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="Issue date">
                      <input type="date" value={form.issue_date} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, issue_date: event.target.value }))} />
                    </BuilderField>
                    <BuilderField label="Expiry date">
                      <input type="date" value={form.expiry_date} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, expiry_date: event.target.value }))} />
                    </BuilderField>
                    <div className="admin-upload-box admin-field--wide">
                      <span className="mono-label">EXISTING CERTIFICATE ATTACHMENT</span>
                      {form.file_name && <span className="admin-file-name">{form.file_name}</span>}
                      <label className="admin-button admin-file-button">
                        <FileUp aria-hidden="true" size={14} /> Upload PDF or image
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                          onChange={(event) => void uploadCertificateAttachment(event)}
                          disabled={pending}
                        />
                      </label>
                      {form.file_path && (
                        <button
                          className="text-button"
                          type="button"
                          disabled={pending}
                          onClick={() => setForm((current) => ({ ...current, file_path: "", file_name: "" }))}
                        >
                          Remove existing attachment
                        </button>
                      )}
                    </div>
                  </>
                )}
                <BuilderField label={contentType === "about" ? "Short professional introduction" : "Short description"} wide>
                  <textarea rows={3} maxLength={500} value={form.summary} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))} />
                </BuilderField>
                {contentType !== "about" && (
                  <BuilderField label="Detail page slug">
                    <input value={form.slug} maxLength={160} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Generated from the title if blank" disabled={pending} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} />
                  </BuilderField>
                )}
                <BuilderField label="Publishing status">
                  <select value={form.status} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ContentStatus }))}>
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </BuilderField>
                {contentType !== "about" && (
                  <BuilderField label={contentType === "experience" ? "Role description"
                    : contentType === "skill" ? "Skill description" : "Certificate description"} wide>
                    <textarea rows={4} maxLength={5000} required={contentType === "experience"} value={form.description} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
                  </BuilderField>
                )}
                <BuilderField label={contentType === "about" ? "Personal photograph" : "Cover image"} wide>
                  <select value={form.cover_media_id} disabled={!selectedPageId || pending} onChange={(event) => setForm((current) => ({ ...current, cover_media_id: event.target.value }))}>
                    <option value="">No cover selected</option>
                    {imageOptions.map((media) => <option key={media.id} value={media.id}>{media.file_name}</option>)}
                  </select>
                  {cover?.url ? (
                    <div className="project-builder-cover-selection">
                      <div className="project-builder-cover-thumbnail">
                        <Image src={cover.url} alt={cover.caption || `${form.title || sectionName} cover`} fill sizes="96px" unoptimized />
                      </div>
                      <span><strong>{form.cover_media_id === cover.id ? "Selected cover" : "Preview image"}</strong><small>{cover.file_name}</small></span>
                    </div>
                  ) : <small className="project-builder-cover-hint">Save this page before uploading its cover image.</small>}
                </BuilderField>
                <div className="admin-editor-actions project-builder-save-actions">
                  <button className="admin-button admin-button--primary" type="submit" disabled={pending}>
                    <Save aria-hidden="true" size={14} /> {pending ? "Saving…" : form.status === "published" ? "Save & publish" : "Save draft"}
                  </button>
                  {form.status === "published" && <button className="admin-button" type="button" disabled={pending} onClick={() => void saveDetails("draft")}>Save as draft</button>}
                  {selectedRecordId && contentType !== "about" && <button className="text-button danger-text" type="button" disabled={pending} onClick={() => void deleteEntry()}>Delete {sectionName}</button>}
                  {baseFormChanged && <span className="project-builder-unsaved">Page changes not saved</span>}
                </div>
                {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
                {message && <p className="admin-feedback" role="status">{message}</p>}
              </div>
            </form>

            <section className="project-builder-block-manager">
              <div className="project-builder-pane-heading">
                <div><span className="project-block-kicker">CONTENT / {String(sortedBlocks.length).padStart(2, "0")} BLOCKS</span><h3>Page structure</h3></div>
                <div className="project-builder-add-block">
                  <select aria-label="Block type" value={blockType} disabled={pending} onChange={(event) => setBlockType(event.target.value as ProjectBlockType)}>
                    {blockTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <button className="admin-button" type="button" disabled={!selectedPageId || pending} onClick={addBlock}><Plus aria-hidden="true" size={14} /> Add block</button>
                </div>
              </div>
              {!selectedPageId && <p className="admin-empty">Save the content record to enable blocks and media uploads.</p>}
              {selectedPageId && sortedBlocks.length === 0 && <p className="admin-empty">No content blocks yet. Add a block to start building this page.</p>}
              <div className="project-block-editor-list">
                {sortedBlocks.map((block, index) => (
                  <article
                    className="project-block-editor-card"
                    key={block.id}
                    draggable={!pending}
                    onDragStart={(event: DragEvent<HTMLElement>) => {
                      setDraggedBlockId(block.id);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", block.id);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData("text/plain") || draggedBlockId;
                      if (sourceId) reorderBlocks(sourceId, block.id);
                      setDraggedBlockId(null);
                    }}
                    onDragEnd={() => setDraggedBlockId(null)}
                  >
                    <header className="project-block-editor-card-heading">
                      <span className="project-block-drag-handle" aria-label="Drag to reorder"><GripVertical aria-hidden="true" size={15} /><span>{String(index + 1).padStart(2, "0")} / {block.type.toUpperCase()}</span></span>
                      <div className="project-block-editor-actions">
                        <button className="icon-button" type="button" aria-label="Move block up" disabled={index === 0 || pending} onClick={() => moveBlock(block.id, -1)}><ArrowUp aria-hidden="true" size={13} /></button>
                        <button className="icon-button" type="button" aria-label="Move block down" disabled={index === sortedBlocks.length - 1 || pending} onClick={() => moveBlock(block.id, 1)}><ArrowDown aria-hidden="true" size={13} /></button>
                        <button className="icon-button" type="button" aria-label={`Duplicate ${block.type} block`} disabled={pending} onClick={() => duplicateBlock(block)}><Copy aria-hidden="true" size={13} /></button>
                        <button className="icon-button danger-button" type="button" aria-label={`Delete ${block.type} block`} disabled={pending} onClick={() => removeBlock(block)}><Trash2 aria-hidden="true" size={13} /></button>
                      </div>
                    </header>
                    <ProjectBlockFields
                      block={block}
                      projectMedia={activeMedia}
                      update={(transform) => updateBlock(block.id, transform)}
                      disabled={pending}
                    />
                  </article>
                ))}
              </div>
              {blockError && <p className="admin-feedback admin-feedback--error" role="alert">{blockError}</p>}
              {selectedPageId && (
                <div className="project-builder-block-save">
                  <button className="admin-button admin-button--primary" type="button" disabled={pending || !blocksChanged} onClick={() => void saveBlocks()}><Save aria-hidden="true" size={14} /> {pending ? "Saving…" : "Save content blocks"}</button>
                  {blocksChanged && <span className="project-builder-unsaved">Unsaved block changes</span>}
                </div>
              )}
            </section>

            <section className="admin-media-manager">
              <div className="admin-manager-heading">
                <div><span className="admin-eyebrow">DETAIL PAGE / MEDIA</span><h2>Page media</h2><p>Private images, videos, and PDFs for this {sectionName}.</p></div>
                <label className={`admin-button admin-file-button${!selectedPageId ? " is-disabled" : ""}`}>
                  <Upload aria-hidden="true" size={14} /> Add files
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4,.webm,image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm" multiple disabled={!selectedPageId || pending} onChange={(event) => void uploadMedia(event)} />
                </label>
              </div>
              {activeMedia.length === 0 ? <p className="admin-empty">Save this page, then upload images, videos, or documents.</p> : (
                <div className="admin-media-list">
                  {activeMedia.map((media) => (
                    <div className="admin-media-row" key={media.id}>
                      <div className="admin-media-preview">
                        {media.media_type === "image" && media.url
                          ? <Image src={media.url} alt={media.caption || media.file_name} fill sizes="80px" unoptimized />
                          : media.media_type === "video" && media.url
                            ? <video controls muted preload="metadata" playsInline src={media.url} />
                            : <span>{media.media_type === "document" ? "PDF" : "UNAVAILABLE"}</span>}
                      </div>
                      <div><strong>{media.file_name}</strong><span>{media.media_type} / {media.mime_type}</span>{referencedMediaIds.includes(media.id) && <small className="admin-media-reference">Used in page content</small>}</div>
                      <button className="icon-button danger-button" type="button" aria-label={`Delete ${media.file_name}`} disabled={pending || referencedMediaIds.includes(media.id)} onClick={() => void deleteMedia(media)}><Trash2 aria-hidden="true" size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="project-builder-pane project-builder-preview-pane" aria-label="Live detail page preview">
            <div className="project-builder-preview-toolbar"><span><i /> LIVE PREVIEW / UNSAVED CHANGES INCLUDED</span><span>{form.status.toUpperCase()}</span></div>
            <div className="project-builder-preview">
              <div className="project-builder-preview-heading"><span>{contentType.toUpperCase()} / DETAIL PAGE</span><strong>PUBLIC PAGE VIEW</strong></div>
              <header className="project-builder-preview-hero">
                <div className="project-builder-preview-cover">
                  {cover?.url ? <Image src={cover.url} alt={cover.caption || `${form.title || sectionName} cover`} fill sizes="(max-width: 1000px) 100vw, 45vw" unoptimized /> : <span>{contentType.toUpperCase()} / COVER IMAGE</span>}
                </div>
                <div className="project-builder-preview-copy">
                  <span>{previewContext} / DOCUMENTED</span>
                  <h2>{form.title || titleLabel}</h2>
                  <p>{form.summary || form.description || "The short description will appear here."}</p>
                </div>
              </header>
              {sortedBlocks.length
                ? <ProjectBlockRenderer blocks={sortedBlocks} media={activeMedia} />
                : <div className="project-builder-preview-empty">Added content blocks will render here.</div>}
              <ProjectMediaArchive
                assets={getUnplacedProjectMedia(activeMedia, sortedBlocks, form.cover_media_id || null, false)}
                projectTitle={form.title || sectionName}
                heading="Uploaded media"
              />
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
