"use client";

import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import type {
  ContentStatus,
  Project,
  ProjectBlock,
  ProjectBlockType,
} from "@/lib/database.types";
import type { AdminProjectMedia } from "@/app/admin/page";
import ProjectBlockRenderer, { ProjectMediaArchive } from "@/components/ProjectBlockRenderer";
import { getProjectCover, getUnplacedProjectMedia } from "@/lib/project-media-presentation";
import { projectBlockSchema, projectSchema } from "@/lib/validation";

type ProjectForm = {
  title: string;
  description: string;
  category: string;
  start_date: string;
  end_date: string;
  cover_media_id: string;
  status: ContentStatus;
};

type ProjectBuilderProps = {
  projects: Project[];
  projectBlocks: ProjectBlock[];
  projectMedia: AdminProjectMedia[];
  renderMediaManager: (projectId: string | null, referencedMediaIds: string[]) => ReactNode;
  onDirtyChange: (dirty: boolean) => void;
};

type MobileView = "editor" | "preview";

const blankProject: ProjectForm = {
  title: "",
  description: "",
  category: "",
  start_date: "",
  end_date: "",
  cover_media_id: "",
  status: "draft",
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

function projectToForm(project: Project): ProjectForm {
  return {
    title: project.title,
    description: project.description,
    category: project.category,
    start_date: project.start_date ?? "",
    end_date: project.end_date ?? "",
    cover_media_id: project.cover_media_id ?? "",
    status: project.status,
  };
}

export function createBlock(
  type: ProjectBlockType,
  owner: { project_id: string | null; content_page_id: string | null },
  sortOrder: number,
): ProjectBlock {
  const row = {
    id: crypto.randomUUID(),
    ...owner,
    sort_order: sortOrder,
    created_at: "",
    updated_at: "",
  };
  switch (type) {
    case "text":
      return { ...row, type, content: { heading: "", body: "" } };
    case "image":
      return { ...row, type, content: { media_id: "", alt_text: "", caption: "" } };
    case "gallery":
      return { ...row, type, content: { media_ids: [], caption: "" } };
    case "video":
      return { ...row, type, content: { media_id: "", caption: "" } };
    case "specifications":
      return { ...row, type, content: { items: [{ label: "", value: "" }] } };
    case "document":
      return { ...row, type, content: { media_id: "", title: "", description: "" } };
    case "highlight":
      return { ...row, type, content: { heading: "", body: "" } };
    case "divider":
      return { ...row, type, content: { variant: "line" } };
  }
}

export function blockData(
  block: ProjectBlock,
  owner: { project_id: string | null; content_page_id: string | null },
  sortOrder: number,
) {
  switch (block.type) {
    case "text":
      return {
        ...owner,
        type: block.type,
        content: {
          ...(block.content.heading?.trim() ? { heading: block.content.heading } : {}),
          body: block.content.body,
        },
        sort_order: sortOrder,
      };
    case "image":
      return {
        ...owner,
        type: block.type,
        content: {
          media_id: block.content.media_id,
          alt_text: block.content.alt_text,
          ...(block.content.caption?.trim() ? { caption: block.content.caption } : {}),
        },
        sort_order: sortOrder,
      };
    case "gallery":
      return {
        ...owner,
        type: block.type,
        content: {
          media_ids: block.content.media_ids,
          ...(block.content.caption?.trim() ? { caption: block.content.caption } : {}),
        },
        sort_order: sortOrder,
      };
    case "video":
      return {
        ...owner,
        type: block.type,
        content: {
          media_id: block.content.media_id,
          ...(block.content.caption?.trim() ? { caption: block.content.caption } : {}),
        },
        sort_order: sortOrder,
      };
    case "specifications":
      return {
        ...owner,
        type: block.type,
        content: block.content,
        sort_order: sortOrder,
      };
    case "document":
      return {
        ...owner,
        type: block.type,
        content: {
          media_id: block.content.media_id,
          title: block.content.title,
          ...(block.content.description?.trim()
            ? { description: block.content.description }
            : {}),
        },
        sort_order: sortOrder,
      };
    case "highlight":
      return {
        ...owner,
        type: block.type,
        content: {
          ...(block.content.heading?.trim() ? { heading: block.content.heading } : {}),
          body: block.content.body,
        },
        sort_order: sortOrder,
      };
    case "divider":
      return {
        ...owner,
        type: block.type,
        content: block.content,
        sort_order: sortOrder,
      };
  }
}

function ProjectField({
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

function BlockTextField({
  label,
  value,
  onChange,
  multiline = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  disabled?: boolean;
}) {
  return (
    <ProjectField label={label} wide={multiline}>
      {multiline ? (
        <textarea value={value} rows={4} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      )}
    </ProjectField>
  );
}

function formatPreviewDate(value: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function errorFromResponse(body: unknown, fallback: string) {
  return body && typeof body === "object" && "message" in body &&
    typeof body.message === "string"
    ? body.message
    : fallback;
}

export function ProjectBlockFields({
  block,
  projectMedia,
  update,
  disabled,
}: {
  block: ProjectBlock;
  projectMedia: AdminProjectMedia[];
  update: (transform: (current: ProjectBlock) => ProjectBlock) => void;
  disabled: boolean;
}) {
  const mediaFor = (type: AdminProjectMedia["media_type"]) =>
    projectMedia.filter((media) => media.media_type === type);

  switch (block.type) {
    case "text":
      return (
        <div className="project-block-editor-fields">
          <BlockTextField
            label="Heading (optional)"
            value={block.content.heading ?? ""}
            disabled={disabled}
            onChange={(heading) => update((current) => current.type === "text"
              ? { ...current, content: { ...current.content, heading } }
              : current)}
          />
          <BlockTextField
            label="Body"
            value={block.content.body}
            multiline
            disabled={disabled}
            onChange={(body) => update((current) => current.type === "text"
              ? { ...current, content: { ...current.content, body } }
              : current)}
          />
        </div>
      );
    case "image":
      return (
        <div className="project-block-editor-fields">
          <ProjectField label="Image asset">
            <select
              value={block.content.media_id}
              disabled={disabled}
              onChange={(event) => update((current) => current.type === "image"
                ? { ...current, content: { ...current.content, media_id: event.target.value } }
                : current)}
            >
              <option value="">Select an uploaded image…</option>
              {mediaFor("image").map((media) => (
                <option key={media.id} value={media.id}>{media.file_name}</option>
              ))}
            </select>
          </ProjectField>
          <BlockTextField
            label="Alternative text"
            value={block.content.alt_text}
            disabled={disabled}
            onChange={(alt_text) => update((current) => current.type === "image"
              ? { ...current, content: { ...current.content, alt_text } }
              : current)}
          />
          <BlockTextField
            label="Caption (optional)"
            value={block.content.caption ?? ""}
            disabled={disabled}
            onChange={(caption) => update((current) => current.type === "image"
              ? { ...current, content: { ...current.content, caption } }
              : current)}
          />
        </div>
      );
    case "gallery":
      return (
        <div className="project-block-editor-fields">
          <ProjectField label="Gallery images" wide>
            <select
              multiple
              size={Math.min(5, Math.max(2, mediaFor("image").length))}
              value={block.content.media_ids}
              disabled={disabled}
              onChange={(event) => {
                const media_ids = Array.from(event.currentTarget.selectedOptions, (option) => option.value);
                update((current) => current.type === "gallery"
                  ? { ...current, content: { ...current.content, media_ids } }
                  : current);
              }}
            >
              {mediaFor("image").map((media) => (
                <option key={media.id} value={media.id}>{media.file_name}</option>
              ))}
            </select>
            <small className="project-block-field-hint">Select multiple images with Ctrl or Command.</small>
          </ProjectField>
          <BlockTextField
            label="Gallery caption (optional)"
            value={block.content.caption ?? ""}
            disabled={disabled}
            onChange={(caption) => update((current) => current.type === "gallery"
              ? { ...current, content: { ...current.content, caption } }
              : current)}
          />
          {mediaFor("image").length === 0 && (
            <p className="admin-empty">Upload image assets for this project before configuring a gallery.</p>
          )}
        </div>
      );
    case "video":
      return (
        <div className="project-block-editor-fields">
          <ProjectField label="Video asset">
            <select
              value={block.content.media_id}
              disabled={disabled}
              onChange={(event) => update((current) => current.type === "video"
                ? { ...current, content: { ...current.content, media_id: event.target.value } }
                : current)}
            >
              <option value="">Select an uploaded video…</option>
              {mediaFor("video").map((media) => (
                <option key={media.id} value={media.id}>{media.file_name}</option>
              ))}
            </select>
          </ProjectField>
          <BlockTextField
            label="Caption (optional)"
            value={block.content.caption ?? ""}
            disabled={disabled}
            onChange={(caption) => update((current) => current.type === "video"
              ? { ...current, content: { ...current.content, caption } }
              : current)}
          />
        </div>
      );
    case "specifications":
      return (
        <div className="project-block-specification-editor">
          {block.content.items.map((item, index) => (
            <div className="project-block-specification-row" key={`${block.id}-spec-${index}`}>
              <BlockTextField
                label={`Label ${index + 1}`}
                value={item.label}
                disabled={disabled}
                onChange={(label) => update((current) => current.type === "specifications"
                  ? {
                      ...current,
                      content: {
                        items: current.content.items.map((spec, itemIndex) =>
                          itemIndex === index ? { ...spec, label } : spec),
                      },
                    }
                  : current)}
              />
              <BlockTextField
                label={`Value ${index + 1}`}
                value={item.value}
                disabled={disabled}
                onChange={(value) => update((current) => current.type === "specifications"
                  ? {
                      ...current,
                      content: {
                        items: current.content.items.map((spec, itemIndex) =>
                          itemIndex === index ? { ...spec, value } : spec),
                      },
                    }
                  : current)}
              />
              <button
                className="icon-button danger-button"
                type="button"
                aria-label={`Remove specification ${index + 1}`}
                disabled={disabled || block.content.items.length <= 1}
                onClick={() => update((current) => current.type === "specifications"
                  ? {
                      ...current,
                      content: {
                        items: current.content.items.filter((_, itemIndex) => itemIndex !== index),
                      },
                    }
                  : current)}
              >
                <Trash2 aria-hidden="true" size={13} />
              </button>
            </div>
          ))}
          <button
            className="text-button project-block-add-spec"
            type="button"
            disabled={disabled || block.content.items.length >= 40}
            onClick={() => update((current) => current.type === "specifications"
              ? {
                  ...current,
                  content: { items: [...current.content.items, { label: "", value: "" }] },
                }
              : current)}
          >
            <Plus aria-hidden="true" size={13} /> Add specification
          </button>
        </div>
      );
    case "document":
      return (
        <div className="project-block-editor-fields">
          <ProjectField label="Document asset">
            <select
              value={block.content.media_id}
              disabled={disabled}
              onChange={(event) => update((current) => current.type === "document"
                ? { ...current, content: { ...current.content, media_id: event.target.value } }
                : current)}
            >
              <option value="">Select an uploaded document…</option>
              {mediaFor("document").map((media) => (
                <option key={media.id} value={media.id}>{media.file_name}</option>
              ))}
            </select>
          </ProjectField>
          <BlockTextField
            label="Document title"
            value={block.content.title}
            disabled={disabled}
            onChange={(title) => update((current) => current.type === "document"
              ? { ...current, content: { ...current.content, title } }
              : current)}
          />
          <BlockTextField
            label="Description (optional)"
            value={block.content.description ?? ""}
            multiline
            disabled={disabled}
            onChange={(description) => update((current) => current.type === "document"
              ? { ...current, content: { ...current.content, description } }
              : current)}
          />
        </div>
      );
    case "highlight":
      return (
        <div className="project-block-editor-fields">
          <BlockTextField
            label="Heading (optional)"
            value={block.content.heading ?? ""}
            disabled={disabled}
            onChange={(heading) => update((current) => current.type === "highlight"
              ? { ...current, content: { ...current.content, heading } }
              : current)}
          />
          <BlockTextField
            label="Highlighted text"
            value={block.content.body}
            multiline
            disabled={disabled}
            onChange={(body) => update((current) => current.type === "highlight"
              ? { ...current, content: { ...current.content, body } }
              : current)}
          />
        </div>
      );
    case "divider":
      return (
        <div className="project-block-editor-fields">
          <ProjectField label="Divider style">
            <select
              value={block.content.variant}
              disabled={disabled}
              onChange={(event) => update((current) => current.type === "divider"
                ? { ...current, content: { variant: event.target.value as "line" | "space" } }
                : current)}
            >
              <option value="line">Fine line</option>
              <option value="space">Open spacing</option>
            </select>
          </ProjectField>
        </div>
      );
  }
}

export default function ProjectBuilder({
  projects,
  projectBlocks,
  projectMedia,
  renderMediaManager,
  onDirtyChange,
}: ProjectBuilderProps) {
  const router = useRouter();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectForm>(blankProject);
  const [baseForm, setBaseForm] = useState<ProjectForm>(blankProject);
  const [blocks, setBlocks] = useState<ProjectBlock[]>([]);
  const [baseBlocks, setBaseBlocks] = useState<ProjectBlock[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [blockType, setBlockType] = useState<ProjectBlockType>("text");
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>("editor");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [blockError, setBlockError] = useState("");

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const activeMedia = projectMedia.filter((media) => media.project_id === selectedProjectId);
  const sortedBlocks = useMemo(
    () => [...blocks].sort((a, b) => a.sort_order - b.sort_order),
    [blocks],
  );
  const projectDirty = JSON.stringify(form) !== JSON.stringify(baseForm);
  const blocksDirty = JSON.stringify(sortedBlocks) !== JSON.stringify(
    [...baseBlocks].sort((a, b) => a.sort_order - b.sort_order),
  );
  const hasUnsavedChanges = projectDirty || blocksDirty;
  const cover = getProjectCover(activeMedia, form.cover_media_id || null);
  const hasSelectedCover = Boolean(form.cover_media_id && cover?.id === form.cover_media_id);
  const unplacedMedia = getUnplacedProjectMedia(activeMedia, sortedBlocks, form.cover_media_id || null);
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
    return [...ids];
  }, [baseBlocks, blocks]);
  const period = [formatPreviewDate(form.start_date), formatPreviewDate(form.end_date)]
    .filter(Boolean)
    .join(" — ");

  useEffect(() => {
    onDirtyChange(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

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
    if (!hasUnsavedChanges) return true;
    return window.confirm("Discard your unsaved project or block changes?");
  }

  function openProject(project: Project) {
    if (project.id === selectedProjectId || !mayLeaveCurrent()) return;
    const projectForm = projectToForm(project);
    const projectProjectBlocks = projectBlocks
      .filter((block) => block.project_id === project.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    setSelectedProjectId(project.id);
    setIsCreating(false);
    setForm(projectForm);
    setBaseForm(projectForm);
    setBlocks(projectProjectBlocks);
    setBaseBlocks(projectProjectBlocks);
    setMessage("");
    setError("");
    setBlockError("");
    setMobileView("editor");
  }

  function startNewProject() {
    if (!mayLeaveCurrent()) return;
    setSelectedProjectId(null);
    setIsCreating(true);
    setForm(blankProject);
    setBaseForm(blankProject);
    setBlocks([]);
    setBaseBlocks([]);
    setMessage("");
    setError("");
    setBlockError("");
    setMobileView("editor");
  }

  function updateBlock(id: string, transform: (current: ProjectBlock) => ProjectBlock) {
    setBlocks((current) => current.map((block) =>
      block.id === id ? transform(block) : block));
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
    if (!selectedProjectId) {
      setBlockError("Save the project details before adding content blocks.");
      return;
    }
    const next = [...sortedBlocks, createBlock(
      blockType,
      { project_id: selectedProjectId, content_page_id: null },
      sortedBlocks.length * 10,
    )];
    setBlocks(next);
    setBlockError("");
  }

  function duplicateBlock(block: ProjectBlock) {
    const index = sortedBlocks.findIndex((item) => item.id === block.id);
    const copy = {
      ...structuredClone(block),
      id: crypto.randomUUID(),
      created_at: "",
      updated_at: "",
    } as ProjectBlock;
    const next = [...sortedBlocks];
    next.splice(index + 1, 0, copy);
    setBlocks(next.map((item, order) => ({ ...item, sort_order: order * 10 })));
    setBlockError("");
  }

  function removeBlock(block: ProjectBlock) {
    if (!window.confirm(`Delete this ${block.type} block? Save the block changes to apply this deletion.`)) return;
    setBlocks((current) => current.filter((item) => item.id !== block.id)
      .map((item, order) => ({ ...item, sort_order: order * 10 })));
    setBlockError("");
  }

  async function saveProject(status = form.status) {
    const candidate = { ...form, status };
    const parsed = projectSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the project fields.");
      return false;
    }
    if (status === "published" && blocksDirty) {
      setError("Save the content block changes before publishing this project.");
      return false;
    }

    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/content/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          id: selectedProjectId ?? "",
          data: parsed.data,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorFromResponse(result, "The project could not be saved."));
      const savedId = result && typeof result === "object" && "id" in result &&
        typeof result.id === "string" ? result.id : selectedProjectId;
      if (!savedId) throw new Error("The project was saved but its identifier was not returned.");

      setSelectedProjectId(savedId);
      setIsCreating(false);
      setForm(candidate);
      setBaseForm(candidate);
      setBlocks((current) => current.map((block) => ({ ...block, project_id: savedId })));
      setBaseBlocks((current) => current.map((block) => ({ ...block, project_id: savedId })));
      setMessage(status === "published" ? "Project published." : "Project draft saved.");
      router.refresh();
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The project could not be saved.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function saveBlocks() {
    if (!selectedProjectId) {
      setBlockError("Save the project details before saving content blocks.");
      return;
    }
    const ordered = sortedBlocks.map((block, index) => ({
      ...block,
      project_id: selectedProjectId,
      sort_order: index * 10,
    }));
    const validated = ordered.map((block, index) => {
      const parsed = projectBlockSchema.safeParse(blockData(
        block,
        { project_id: selectedProjectId, content_page_id: null },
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
        const result: unknown = await response.json();
        if (!response.ok) throw new Error(errorFromResponse(result, "A removed block could not be deleted."));
        baseline = baseline.filter((block) => block.id !== removed.id);
        setBaseBlocks(baseline);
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
        const result: unknown = await response.json();
        if (!response.ok) throw new Error(errorFromResponse(result, `The ${block.type} block could not be saved.`));
        const savedId = result && typeof result === "object" && "id" in result &&
          typeof result.id === "string" ? result.id : (exists ? block.id : null);
        if (!savedId) throw new Error("A block was saved but its identifier was not returned.");

        const savedBlock = { ...block, id: savedId };
        currentBlocks[index] = savedBlock;
        baseline = [
          ...baseline.filter((saved) => saved.id !== savedId && saved.id !== block.id),
          savedBlock,
        ];
        setBlocks([...currentBlocks]);
        setBaseBlocks([...baseline]);
      }

      setBlocks(currentBlocks);
      setBaseBlocks(currentBlocks);
      setMessage("Project content saved.");
      router.refresh();
    } catch (requestError) {
      setBlockError(requestError instanceof Error
        ? requestError.message
        : "Project content could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function deleteProject() {
    if (!selectedProject) return;
    if (!mayLeaveCurrent()) return;
    if (!window.confirm(`Delete “${selectedProject.title}”? This also removes its media and content blocks.`)) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/content/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: selectedProject.id }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorFromResponse(result, "The project could not be deleted."));
      setSelectedProjectId(null);
      setIsCreating(false);
      setForm(blankProject);
      setBaseForm(blankProject);
      setBlocks([]);
      setBaseBlocks([]);
      setMessage("Project deleted.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The project could not be deleted.");
    } finally {
      setPending(false);
    }
  }

  function renderBlockEditor(block: ProjectBlock, index: number) {
    const update = (transform: (current: ProjectBlock) => ProjectBlock) =>
      updateBlock(block.id, transform);
    return (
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
          <span className="project-block-drag-handle" aria-label="Drag to reorder">
            <GripVertical aria-hidden="true" size={15} />
            <span>{String(index + 1).padStart(2, "0")} / {block.type.toUpperCase()}</span>
          </span>
          <div className="project-block-editor-actions">
            <button className="icon-button" type="button" aria-label="Move block up" disabled={index === 0 || pending} onClick={() => moveBlock(block.id, -1)}>
              <ArrowUp aria-hidden="true" size={13} />
            </button>
            <button className="icon-button" type="button" aria-label="Move block down" disabled={index === sortedBlocks.length - 1 || pending} onClick={() => moveBlock(block.id, 1)}>
              <ArrowDown aria-hidden="true" size={13} />
            </button>
            <button className="icon-button" type="button" aria-label={`Duplicate ${block.type} block`} disabled={pending} onClick={() => duplicateBlock(block)}>
              <Copy aria-hidden="true" size={13} />
            </button>
            <button className="icon-button danger-button" type="button" aria-label={`Delete ${block.type} block`} disabled={pending} onClick={() => removeBlock(block)}>
              <Trash2 aria-hidden="true" size={13} />
            </button>
          </div>
        </header>
        <ProjectBlockFields block={block} projectMedia={activeMedia} update={update} disabled={pending} />
      </article>
    );
  }

  return (
    <section className="project-builder">
      <div className="admin-manager-heading">
        <div>
          <span className="admin-eyebrow">PROJECTS / FLEXIBLE PAGE BUILDER</span>
          <h2>Project case studies</h2>
          <p>Compose a project page from ordered content blocks. Drafts remain private until published.</p>
        </div>
        <button className="admin-button" type="button" onClick={startNewProject} disabled={pending}>
          <Plus aria-hidden="true" size={15} /> New project
        </button>
      </div>

      <div className="project-builder-project-list" aria-label="Projects">
        {projects.length === 0 ? (
          <p className="admin-empty">No projects have been added.</p>
        ) : projects.map((project) => (
          <button
            className={`project-builder-project-choice${selectedProjectId === project.id ? " is-active" : ""}`}
            key={project.id}
            type="button"
            disabled={pending}
            onClick={() => openProject(project)}
          >
            <span>{project.title}</span>
            <small>{project.category || "PROJECT"} / {project.status.toUpperCase()}</small>
          </button>
        ))}
      </div>

      <div className="project-builder-view-switch" role="tablist" aria-label="Project builder view">
        <button type="button" role="tab" aria-selected={mobileView === "editor"} className={mobileView === "editor" ? "active" : ""} onClick={() => setMobileView("editor")}>Editor</button>
        <button type="button" role="tab" aria-selected={mobileView === "preview"} className={mobileView === "preview" ? "active" : ""} onClick={() => setMobileView("preview")}>Live preview</button>
      </div>

      {!selectedProjectId && !isCreating ? (
        <div className="project-builder-empty">
          <span className="project-block-kicker">PROJECT EDITOR / READY</span>
          <p>Select a project to edit it or create a new project to begin.</p>
        </div>
      ) : (
        <div className={`project-builder-layout project-builder-layout--${mobileView}`}>
          <div className="project-builder-pane project-builder-editor-pane">
            <form
              className="project-builder-project-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveProject();
              }}
            >
              <div className="project-builder-pane-heading">
                <div>
                  <span className="project-block-kicker">{selectedProjectId ? "PROJECT RECORD" : "NEW RECORD / UNSAVED"}</span>
                  <h3>{selectedProject?.title || (isCreating ? "New project" : "Project editor")}</h3>
                </div>
                {selectedProject && <span className={`status-tag status-tag--${selectedProject.status}`}>{selectedProject.status}</span>}
              </div>
              <div className="admin-editor project-builder-project-fields">
                <ProjectField label="Project title">
                  <input value={form.title} maxLength={200} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
                </ProjectField>
                <ProjectField label="Category">
                  <input value={form.category} maxLength={120} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} />
                </ProjectField>
                <ProjectField label="Description" wide>
                  <textarea value={form.description} rows={4} maxLength={5000} required disabled={pending} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
                </ProjectField>
                <ProjectField label="Start date">
                  <input type="date" value={form.start_date} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, start_date: event.target.value }))} />
                </ProjectField>
                <ProjectField label="End date">
                  <input type="date" value={form.end_date} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, end_date: event.target.value }))} />
                </ProjectField>
                <ProjectField label="Cover image" wide>
                  <select value={form.cover_media_id} disabled={!selectedProjectId || pending} onChange={(event) => setForm((current) => ({ ...current, cover_media_id: event.target.value }))}>
                    <option value="">Use the first available image</option>
                    {imageOptions.map((media) => (
                      <option key={media.id} value={media.id}>{media.file_name}</option>
                    ))}
                  </select>
                  {cover ? (
                    <div className="project-builder-cover-selection">
                      <div className="project-builder-cover-thumbnail">
                        <Image
                          src={cover.url}
                          alt={cover.caption || `${form.title || "Project"} cover image`}
                          fill
                          sizes="96px"
                          unoptimized
                        />
                      </div>
                      <span>
                        <strong>{hasSelectedCover ? "Selected cover" : "Automatic cover"}</strong>
                        <small>
                          {hasSelectedCover && form.cover_media_id !== baseForm.cover_media_id
                            ? "Cover selection not saved"
                            : cover.file_name}
                        </small>
                      </span>
                    </div>
                  ) : (
                    <small className="project-builder-cover-hint">Upload an image to set a project cover.</small>
                  )}
                </ProjectField>
                <ProjectField label="Publishing status">
                  <select value={form.status} disabled={pending} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ContentStatus }))}>
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </ProjectField>
                <div className="admin-editor-actions project-builder-save-actions">
                  <button className="admin-button admin-button--primary" type="submit" disabled={pending}>
                    <Save aria-hidden="true" size={14} /> {pending ? "Saving…" : form.status === "published" ? "Save & publish" : "Save draft"}
                  </button>
                  {form.status === "published" && (
                    <button className="admin-button" type="button" disabled={pending} onClick={() => void saveProject("draft")}>Save as draft</button>
                  )}
                  {selectedProjectId && (
                    <button className="text-button danger-text" type="button" disabled={pending} onClick={() => void deleteProject()}>Delete project</button>
                  )}
                  {projectDirty && <span className="project-builder-unsaved">Project changes not saved</span>}
                </div>
                {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
                {message && <p className="admin-feedback" role="status">{message}</p>}
              </div>
            </form>

            <section className="project-builder-block-manager">
              <div className="project-builder-pane-heading">
                <div>
                  <span className="project-block-kicker">CONTENT / {String(sortedBlocks.length).padStart(2, "0")} BLOCKS</span>
                  <h3>Page structure</h3>
                </div>
                <div className="project-builder-add-block">
                  <select aria-label="Block type" value={blockType} disabled={pending} onChange={(event) => setBlockType(event.target.value as ProjectBlockType)}>
                    {blockTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <button className="admin-button" type="button" disabled={!selectedProjectId || pending} onClick={addBlock}>
                    <Plus aria-hidden="true" size={14} /> Add block
                  </button>
                </div>
              </div>
              {!selectedProjectId && (
                <p className="admin-empty">Save the project details to enable content blocks and project media.</p>
              )}
              {selectedProjectId && sortedBlocks.length === 0 && (
                <p className="admin-empty">No content blocks yet. Add a block to start building the case study.</p>
              )}
              <div className="project-block-editor-list">
                {sortedBlocks.map(renderBlockEditor)}
              </div>
              {blockError && <p className="admin-feedback admin-feedback--error" role="alert">{blockError}</p>}
              {selectedProjectId && (
                <div className="project-builder-block-save">
                  <button className="admin-button admin-button--primary" type="button" disabled={pending || !blocksDirty} onClick={() => void saveBlocks()}>
                    <Save aria-hidden="true" size={14} /> {pending ? "Saving…" : "Save content blocks"}
                  </button>
                  {blocksDirty && <span className="project-builder-unsaved">Unsaved block changes</span>}
                </div>
              )}
            </section>
            {renderMediaManager(selectedProjectId, referencedMediaIds)}
          </div>

          <aside className="project-builder-pane project-builder-preview-pane" aria-label="Live project preview">
            <div className="project-builder-preview-toolbar">
              <span><i /> LIVE PREVIEW / UNSAVED CHANGES INCLUDED</span>
              <span>{form.status.toUpperCase()}</span>
            </div>
            <div className="project-builder-preview">
              <div className="project-builder-preview-heading">
                <span>CASE STUDY / {form.category || "PROJECT"}</span>
                <strong>PUBLIC PAGE VIEW</strong>
              </div>
              <header className="project-builder-preview-hero">
                <div className="project-builder-preview-cover">
                  {cover?.url ? (
                    <Image src={cover.url} alt={cover.caption || `${form.title || "Project"} cover`} fill sizes="(max-width: 1000px) 100vw, 45vw" unoptimized />
                  ) : (
                    <span>PROJECT / COVER IMAGE</span>
                  )}
                </div>
                <div className="project-builder-preview-copy">
                  <span>{form.category || "PROJECT"} / DOCUMENTED</span>
                  <h2>{form.title || "Project title"}</h2>
                  <p>{form.description || "The project description will appear here in the public case study."}</p>
                  {(form.start_date || form.end_date) && <small>{period}</small>}
                </div>
              </header>
              {sortedBlocks.length ? (
                <ProjectBlockRenderer blocks={sortedBlocks} media={activeMedia} />
              ) : (
                <div className="project-builder-preview-empty">Added content blocks will render here.</div>
              )}
              <ProjectMediaArchive
                assets={unplacedMedia}
                projectTitle={form.title || "Project"}
                heading="Uploaded media"
              />
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
