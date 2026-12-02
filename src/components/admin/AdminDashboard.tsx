"use client";

import Image from "next/image";
import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowUp, FileUp, LogOut, Plus, Save, Trash2, Upload } from "lucide-react";
import type {
  Certificate,
  ContactSubmission,
  Experience,
  Project,
  ProjectMedia,
  Skill,
  SkillCategory,
  SiteSettings,
} from "@/lib/database.types";
import type { AdminInitialData } from "@/app/admin/page";
import { removeAdminUpload, uploadAdminFile } from "@/lib/admin-upload";
import ProjectBuilder from "@/components/admin/ProjectBuilder";
import FlexibleContentBuilder from "@/components/admin/FlexibleContentBuilder";

type FormValue = string | number | boolean;
type AdminEntry = {
  id: string;
  title: string;
  subtitle: string;
  values: Record<string, FormValue>;
  status?: string;
};
type FieldType = "text" | "date" | "number" | "textarea" | "select" | "checkbox" | "tags" | "hidden";
type FieldOption = { value: string; label: string };
type FieldDefinition = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: FieldOption[];
  helpText?: string;
};
type ResourceName = "experience" | "skill-categories" | "skills" | "certificates" | "projects" | "project-media";

const navigation = [
  ["overview", "Overview"],
  ["about", "About"],
  ["experience", "Experience"],
  ["skills", "Skills"],
  ["certificates", "Certificates"],
  ["projects", "Projects"],
  ["messages", "Messages"],
  ["resume", "Resume"],
  ["settings", "Site settings"],
] as const;

type DashboardTab = (typeof navigation)[number][0];

function rowValues(row: Experience | SkillCategory | Skill | Certificate | Project | ProjectMedia) {
  const values: Record<string, FormValue> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === null) values[key] = "";
    else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      values[key] = value;
    } else if (Array.isArray(value)) {
      values[key] = value.join("\n");
    }
  }
  return values;
}

function toEntry(
  row: Experience | SkillCategory | Skill | Certificate | Project | ProjectMedia,
  title: string,
  subtitle: string,
): AdminEntry {
  const values = rowValues(row);
  return {
    id: row.id,
    title,
    subtitle,
    values,
    status: "status" in row ? row.status : undefined,
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function AdminEntityManager({
  title,
  description,
  resource,
  fields,
  records,
  emptyLabel,
  onSelectRecord,
  uploadKind,
}: {
  title: string;
  description: string;
  resource: ResourceName;
  fields: FieldDefinition[];
  records: AdminEntry[];
  emptyLabel: string;
  onSelectRecord?: (id: string | null) => void;
  uploadKind?: "certificate";
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, FormValue>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const selectedRecord = records.find((record) => record.id === selectedId);

  function startNew() {
    setSelectedId(null);
    onSelectRecord?.(null);
    setValues(Object.fromEntries(fields.map((field) => [field.key, field.type === "checkbox" ? false : ""])));
    setNotice("");
    setError("");
  }

  function startEdit(record: AdminEntry) {
    setSelectedId(record.id);
    onSelectRecord?.(record.id);
    setValues({ ...record.values });
    setNotice("");
    setError("");
  }

  function setField(key: string, value: FormValue) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    const data: Record<string, FormValue | string[]> = {};
    for (const field of fields) {
      if (field.type === "hidden") {
        data[field.key] = String(values[field.key] ?? "");
      } else if (field.type === "tags") {
        data[field.key] = String(values[field.key] ?? "")
          .split("\n")
          .map((value) => value.trim())
          .filter(Boolean);
      } else if (field.type === "number") {
        const numericValue = Number(values[field.key] ?? 0);
        if (!Number.isFinite(numericValue)) {
          setPending(false);
          setError(`${field.label} must be a number.`);
          return;
        }
        data[field.key] = numericValue;
      } else {
        data[field.key] = values[field.key] ?? (field.type === "checkbox" ? false : "");
      }
    }

    try {
      const response = await fetch(`/api/admin/content/${resource}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", id: selectedId ?? "", data }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "The record could not be saved.");
        return;
      }
      setNotice("Changes saved.");
      setSelectedId(null);
      onSelectRecord?.(null);
      setValues({});
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setPending(false);
    }
  }

  async function remove(record: AdminEntry) {
    if (!window.confirm(`Delete “${record.title}”? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await fetch(`/api/admin/content/${resource}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: record.id }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "The record could not be deleted.");
        router.refresh();
        return;
      }
      if (selectedId === record.id) startNew();
      setNotice("Record deleted.");
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setPending(false);
    }
  }

  async function uploadCertificate(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await uploadAdminFile(file, "certificate");
      setField("file_path", result.path);
      setField("file_name", result.fileName);
      setNotice("File uploaded. Save the certificate record to publish the attachment.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      event.target.value = "";
      setPending(false);
    }
  }

  return (
    <div className="admin-manager">
      <div className="admin-manager-heading">
        <div>
          <span className="admin-eyebrow">CONTENT / {resource.toUpperCase()}</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <button className="admin-button" type="button" onClick={startNew}>
          <Plus aria-hidden="true" size={15} /> New entry
        </button>
      </div>

      <div className="admin-manager-grid">
        <div className="admin-record-list">
          {records.length === 0
            ? <p className="admin-empty">{emptyLabel}</p>
            : records.map((record) => (
                <article className={`admin-record${selectedId === record.id ? " admin-record--selected" : ""}`} key={record.id}>
                  <button className="admin-record-main" type="button" onClick={() => startEdit(record)}>
                    <span className="admin-record-title">{record.title}</span>
                    <span className="admin-record-subtitle">{record.subtitle}</span>
                  </button>
                  <div className="admin-record-meta">
                    {record.status && <span className={`status-tag status-tag--${record.status}`}>{record.status}</span>}
                    <button className="icon-button danger-button" type="button" aria-label={`Delete ${record.title}`} onClick={() => void remove(record)} disabled={pending}>
                      <Trash2 aria-hidden="true" size={14} />
                    </button>
                  </div>
                </article>
              ))}
        </div>

        <form className="admin-editor" onSubmit={save}>
          <div className="admin-editor-heading">
            <span className="mono-label">{selectedRecord ? "EDIT RECORD" : "NEW RECORD"}</span>
            <span className="admin-editor-id">{selectedId ? selectedId.slice(0, 8).toUpperCase() : "UNSAVED"}</span>
          </div>
          {fields.filter((field) => field.type !== "hidden").map((field) => (
            <label className={`admin-field${field.type === "textarea" || field.type === "tags" ? " admin-field--wide" : ""}`} key={field.key}>
              <span>{field.label}{field.required && <i aria-hidden="true"> *</i>}</span>
              {field.type === "textarea" || field.type === "tags" ? (
                <textarea
                  required={field.required}
                  value={String(values[field.key] ?? "")}
                  onChange={(event) => setField(field.key, event.target.value)}
                  rows={field.type === "tags" ? 4 : 5}
                  placeholder={field.placeholder}
                />
              ) : field.type === "select" ? (
                <select
                  required={field.required}
                  value={String(values[field.key] ?? "")}
                  onChange={(event) => setField(field.key, event.target.value)}
                >
                  <option value="">Select…</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              ) : field.type === "checkbox" ? (
                <span className="admin-checkbox-wrap">
                  <input
                    checked={Boolean(values[field.key])}
                    type="checkbox"
                    onChange={(event) => setField(field.key, event.target.checked)}
                  />
                  <span>{field.helpText ?? "Enabled"}</span>
                </span>
              ) : (
                <input
                  required={field.required}
                  type={field.type === "hidden" ? "text" : field.type}
                  value={String(values[field.key] ?? "")}
                  onChange={(event) => setField(field.key, field.type === "number" ? Number(event.target.value) : event.target.value)}
                  placeholder={field.placeholder}
                />
              )}
            </label>
          ))}
          {uploadKind === "certificate" && (
            <div className="admin-upload-box">
              <span className="mono-label">CERTIFICATE DOCUMENT</span>
              {values.file_name && <span className="admin-file-name">{String(values.file_name)}</span>}
              <label className="admin-button admin-file-button">
                <FileUp aria-hidden="true" size={14} /> Upload PDF or image
                <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => void uploadCertificate(event)} disabled={pending} />
              </label>
              {Boolean(values.file_path) && (
                <button className="text-button" type="button" onClick={() => { setField("file_path", ""); setField("file_name", ""); }}>
                  Remove attachment
                </button>
              )}
            </div>
          )}
          {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
          {notice && <p className="admin-feedback" role="status">{notice}</p>}
          <div className="admin-editor-actions">
            <button className="admin-button admin-button--primary" type="submit" disabled={pending}>
              <Save aria-hidden="true" size={14} /> {pending ? "Saving…" : "Save record"}
            </button>
            {selectedId && <button className="text-button" type="button" onClick={startNew}>Cancel editing</button>}
          </div>
        </form>
      </div>
    </div>
  );
}

function ProjectMediaManager({
  projectId,
  projects,
  media,
  referencedMediaIds,
}: {
  projectId: string | null;
  projects: Project[];
  media: (ProjectMedia & { url: string | null })[];
  referencedMediaIds: string[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selectedProject = projects.find((project) => project.id === projectId);
  const projectMedia = media.filter((item) => item.project_id === projectId).sort((a, b) => a.sort_order - b.sort_order);

  async function uploadFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!projectId || files.length === 0) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      for (const [index, file] of files.entries()) {
        const uploaded = await uploadAdminFile(file, "project", projectId);
        const response = await fetch("/api/admin/content/project-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save",
            id: "",
            data: {
              project_id: projectId,
              media_type: uploaded.mimeType.startsWith("image/")
                ? "image"
                : uploaded.mimeType.startsWith("video/")
                  ? "video"
                  : "document",
              file_path: uploaded.path,
              file_name: uploaded.fileName,
              mime_type: uploaded.mimeType,
              caption: "",
              sort_order: Math.min(projectMedia.length + index, 10000),
            },
          }),
        });
        if (!response.ok) {
          await removeAdminUpload(uploaded.path);
          const result = (await response.json()) as { message?: string };
          throw new Error(result.message ?? `Unable to attach ${file.name}.`);
        }
      }
      setMessage(`${files.length} file${files.length === 1 ? "" : "s"} uploaded.`);
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
      router.refresh();
    } finally {
      event.target.value = "";
      setPending(false);
    }
  }

  async function changeOrder(item: ProjectMedia, direction: -1 | 1) {
    const currentIndex = projectMedia.findIndex((mediaItem) => mediaItem.id === item.id);
    const target = projectMedia[currentIndex + direction];
    if (!target) return;
    setPending(true);
    setError("");
    const first = { ...item, sort_order: target.sort_order };
    const second = { ...target, sort_order: item.sort_order };
    try {
      const [firstResponse, secondResponse] = await Promise.all(
        [first, second].map((mediaItem) => fetch("/api/admin/content/project-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save", id: mediaItem.id, data: mediaItem }),
        })),
      );
      if (!firstResponse.ok || !secondResponse.ok) throw new Error("Media order could not be updated.");
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setPending(false);
    }
  }

  async function remove(item: ProjectMedia) {
    if (referencedMediaIds.includes(item.id)) {
      setError("Remove this media from its project content blocks and save those changes first.");
      return;
    }
    if (!window.confirm(`Delete “${item.file_name}”? This removes the file permanently.`)) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/content/project-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Media could not be deleted.");
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="admin-media-manager">
      <div className="admin-manager-heading">
        <div>
          <span className="admin-eyebrow">PROJECT ASSETS / MEDIA</span>
          <h2>Project media</h2>
          <p>{selectedProject ? `Manage media for ${selectedProject.title}.` : "Select a project to upload or arrange its images, videos, and documents."}</p>
        </div>
        <label className={`admin-button admin-file-button${!projectId ? " is-disabled" : ""}`}>
          <Upload aria-hidden="true" size={14} /> Add files
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4,.webm,image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm"
            multiple
            onChange={(event) => void uploadFiles(event)}
            disabled={!projectId || pending}
          />
        </label>
      </div>
      {projectMedia.length === 0
        ? <p className="admin-empty">{projectId ? "No project media yet." : "Choose a project from its editor to get started."}</p>
        : <div className="admin-media-list">
            {projectMedia.map((item, index) => (
              <div className="admin-media-row" key={item.id}>
                <span className="admin-media-order">0{index + 1}</span>
                <div className="admin-media-preview">
                  {item.media_type === "image" && item.url ? (
                    <Image src={item.url} alt={item.caption || item.file_name} fill sizes="80px" unoptimized />
                  ) : item.media_type === "video" && item.url ? (
                    <video controls muted preload="metadata" playsInline src={item.url} />
                  ) : (
                    <span>{item.media_type === "document" ? "PDF" : "UNAVAILABLE"}</span>
                  )}
                </div>
                <div>
                  <strong>{item.file_name}</strong>
                  <span>{item.media_type} / {item.mime_type}</span>
                  {referencedMediaIds.includes(item.id) && <small className="admin-media-reference">Used in project content</small>}
                </div>
                <div className="admin-media-actions">
                  <button className="icon-button" type="button" aria-label={`Move ${item.file_name} up`} disabled={index === 0 || pending} onClick={() => void changeOrder(item, -1)}><ArrowUp aria-hidden="true" size={14} /></button>
                  <button className="icon-button" type="button" aria-label={`Move ${item.file_name} down`} disabled={index === projectMedia.length - 1 || pending} onClick={() => void changeOrder(item, 1)}><ArrowDown aria-hidden="true" size={14} /></button>
                  <button className="icon-button danger-button" type="button" aria-label={`Delete ${item.file_name}`} disabled={pending || referencedMediaIds.includes(item.id)} onClick={() => void remove(item)}><Trash2 aria-hidden="true" size={14} /></button>
                </div>
              </div>
            ))}
          </div>}
      {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
      {message && <p className="admin-feedback" role="status">{message}</p>}
    </section>
  );
}

function ContactMessages({ messages }: { messages: ContactSubmission[] }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function updateMessage(message: ContactSubmission, action: "read" | "delete") {
    if (action === "delete" && !window.confirm(`Delete the message from ${message.full_name}? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await fetch("/api/admin/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "read"
          ? { action, id: message.id, is_read: !message.is_read }
          : { action, id: message.id }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "The message could not be updated.");
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }

  return (
    <div className="admin-manager">
      <div className="admin-manager-heading">
        <div><span className="admin-eyebrow">PRIVATE INBOX</span><h2>Contact messages</h2><p>Only the authorized administrator can view these submissions.</p></div>
      </div>
      {messages.length === 0
        ? <p className="admin-empty">No messages have been received.</p>
        : <div className="admin-message-list">
            {messages.map((message) => (
              <article className={`admin-message${message.is_read ? "" : " admin-message--unread"}`} key={message.id}>
                <div className="admin-message-heading">
                  <div><span className="mono-label">{new Date(message.created_at).toLocaleString()}</span><h3>{message.subject}</h3></div>
                  <span className={`status-tag status-tag--${message.is_read ? "read" : "unread"}`}>{message.is_read ? "read" : "unread"}</span>
                </div>
                <p className="admin-message-person">{message.full_name}</p>
                <div className="admin-message-contact">
                  {message.email && <a href={`mailto:${message.email}`}>{message.email}</a>}
                  {message.phone && <a href={`tel:${message.phone}`}>{message.phone}</a>}
                </div>
                <p className="admin-message-body">{message.message}</p>
                <div className="admin-message-actions">
                  <button className="text-button" type="button" onClick={() => void updateMessage(message, "read")}>
                    Mark as {message.is_read ? "unread" : "read"}
                  </button>
                  <button className="text-button danger-text" type="button" onClick={() => void updateMessage(message, "delete")}>
                    Delete message
                  </button>
                </div>
              </article>
            ))}
          </div>}
      {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
    </div>
  );
}

function ResumeManager({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPending(true);
    setMessage("");
    setError("");
    let uploadedPath: string | null = null;
    let published = false;
    try {
      const uploaded = await uploadAdminFile(file, "resume");
      uploadedPath = uploaded.path;
      const response = await fetch("/api/admin/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: uploaded.path,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
        }),
      });
      const result = (await response.json()) as { message?: string; warning?: boolean };
      if (!response.ok) throw new Error(result.message ?? "The resume could not be uploaded.");
      published = true;
      setMessage(result.warning ? result.message ?? "Resume replaced with a cleanup warning." : "Resume uploaded and published.");
      router.refresh();
    } catch (requestError) {
      let message = errorMessage(requestError);
      if (uploadedPath && !published) {
        try {
          await removeAdminUpload(uploadedPath);
        } catch {
          message += " The uploaded file could not be removed.";
        }
      }
      setError(message);
    } finally {
      event.target.value = "";
      setPending(false);
    }
  }

  return (
    <div className="admin-manager">
      <div className="admin-manager-heading">
        <div><span className="admin-eyebrow">PUBLIC DOWNLOAD / PDF</span><h2>Resume</h2><p>Upload replaces the current downloadable PDF. The file remains in private storage and is served using a short-lived URL.</p></div>
      </div>
      <div className="admin-resume-panel">
        <div>
          <span className="mono-label">CURRENT DOCUMENT</span>
          <strong>{settings.resume_file_name ?? "No resume uploaded"}</strong>
          {settings.resume_file_name && <small>Last updated {new Date(settings.updated_at).toLocaleString()}</small>}
        </div>
        <label className="admin-button admin-button--primary admin-file-button">
          <FileUp aria-hidden="true" size={14} /> {pending ? "Uploading…" : settings.resume_file_name ? "Replace resume" : "Upload resume"}
          <input type="file" accept=".pdf,application/pdf" onChange={(event) => void upload(event)} disabled={pending} />
        </label>
      </div>
      {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
      {message && <p className="admin-feedback" role="status">{message}</p>}
    </div>
  );
}

function SiteSettingsManager({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const [siteTitle, setSiteTitle] = useState(settings.site_title);
  const [siteDescription, setSiteDescription] = useState(settings.site_description);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site_title: siteTitle, site_description: siteDescription }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Website settings could not be saved.");
      setMessage(result.message ?? "Website settings saved.");
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="admin-manager">
      <div className="admin-manager-heading">
        <div>
          <span className="admin-eyebrow">SITE CONFIGURATION</span>
          <h2>Website settings</h2>
          <p>Update the portfolio title and professional summary without editing application code.</p>
        </div>
      </div>
      <form className="admin-editor" onSubmit={(event) => void save(event)}>
        <label className="admin-field admin-field--wide">
          <span>Website title</span>
          <input value={siteTitle} onChange={(event) => setSiteTitle(event.target.value)} maxLength={120} required />
        </label>
        <label className="admin-field admin-field--wide">
          <span>Website description</span>
          <textarea value={siteDescription} onChange={(event) => setSiteDescription(event.target.value)} maxLength={500} required />
        </label>
        <div className="admin-editor-actions">
          <button className="admin-button admin-button--primary" type="submit" disabled={pending}>
            <Save aria-hidden="true" size={14} /> {pending ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>
      {error && <p className="admin-feedback admin-feedback--error" role="alert">{error}</p>}
      {message && <p className="admin-feedback" role="status">{message}</p>}
    </div>
  );
}

export function AdminDashboard({
  initialData,
  sessionExpiresAt,
}: {
  initialData: AdminInitialData;
  sessionExpiresAt: number;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [projectBuilderDirty, setProjectBuilderDirty] = useState(false);
  const [flexibleBuilderDirty, setFlexibleBuilderDirty] = useState(false);
  const unreadCount = initialData.messages.filter((message) => !message.is_read).length;

  useEffect(() => {
    let redirecting = false;
    let timeout: number | undefined;
    const channel = typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel("portfolio-admin-session");

    const redirectForExpiredSession = () => {
      if (redirecting) return;
      redirecting = true;
      channel?.postMessage({ type: "session-expired" });
      void fetch("/api/admin/logout", { method: "POST" })
        .catch(() => undefined)
        .finally(() => window.location.replace("/admin/login?reason=session-expired"));
    };

    const checkSessionExpiry = () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (Date.now() >= sessionExpiresAt) {
        redirectForExpiredSession();
        return;
      }
      timeout = window.setTimeout(
        redirectForExpiredSession,
        sessionExpiresAt - Date.now(),
      );
    };

    if (channel) {
      channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === "session-expired") {
          window.location.replace("/admin/login?reason=session-expired");
        }
      };
    }

    checkSessionExpiry();
    window.addEventListener("focus", checkSessionExpiry);
    document.addEventListener("visibilitychange", checkSessionExpiry);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", checkSessionExpiry);
      document.removeEventListener("visibilitychange", checkSessionExpiry);
      channel?.close();
    };
  }, [sessionExpiresAt]);

  function isBuilderDirty(tab: DashboardTab) {
    return tab === "projects" ? projectBuilderDirty
      : tab === "about" || tab === "experience" || tab === "skills" || tab === "certificates"
        ? flexibleBuilderDirty
        : false;
  }

  function changeTab(tab: DashboardTab) {
    if (activeTab !== tab && isBuilderDirty(activeTab)) {
      if (!window.confirm("Discard your unsaved detail page or block changes and leave the content builder?")) return;
      setProjectBuilderDirty(false);
      setFlexibleBuilderDirty(false);
    }
    setActiveTab(tab);
  }

  async function logout() {
    if (isBuilderDirty(activeTab) &&
      !window.confirm("Discard your unsaved page or block changes and log out?")) return;
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.replace("/admin/login");
    } catch {
      router.replace("/admin/login");
    }
  }

  const tabContent = () => {
    switch (activeTab) {
      case "overview":
        return (
          <section className="admin-overview">
            <span className="admin-eyebrow">CONTROL ROOM / OVERVIEW</span>
            <h2>Portfolio operations.</h2>
            <p>Manage verified professional details and choose what appears publicly. Draft content remains private.</p>
            <div className="admin-stat-grid">
              {[
                ["Experience", initialData.experiences.length],
                ["Skills", initialData.skills.length],
                ["Certificates", initialData.certificates.length],
                ["Projects", initialData.projects.length],
                ["Unread messages", unreadCount],
              ].map(([label, count]) => (
                <div className="admin-stat" key={label}>
                  <span>{label}</span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
            <div className="admin-note">
              <span className="state-mark" aria-hidden="true" />
              <p>Only content marked <strong>Published</strong> is visible to visitors. Content is intentionally empty until verified records are added.</p>
            </div>
          </section>
        );
      case "experience":
        return (
          <FlexibleContentBuilder
            contentType="experience"
            experiences={initialData.experiences}
            skills={initialData.skills}
            certificates={initialData.certificates}
            skillCategories={initialData.skillCategories}
            contentPages={initialData.contentPages}
            projectBlocks={initialData.projectBlocks}
            projectMedia={initialData.projectMedia}
            onDirtyChange={setFlexibleBuilderDirty}
          />
        );
      case "about":
        return <FlexibleContentBuilder
          contentType="about"
          experiences={initialData.experiences}
          skills={initialData.skills}
          certificates={initialData.certificates}
          skillCategories={initialData.skillCategories}
          contentPages={initialData.contentPages}
          projectBlocks={initialData.projectBlocks}
          projectMedia={initialData.projectMedia}
          onDirtyChange={setFlexibleBuilderDirty}
        />;
      case "skills": {
        return (
          <div className="admin-submanagers">
            <AdminEntityManager
              title="Skill categories"
              description="Create and order visual groups. Removing a category also removes its associated skills."
              resource="skill-categories"
              emptyLabel="No skill categories have been created."
              records={initialData.skillCategories.map((row) => toEntry(row, row.name, row.description || "Category"))}
              fields={[
                { key: "name", label: "Category name", type: "text", required: true },
                { key: "description", label: "Description", type: "textarea" },
                { key: "sort_order", label: "Display order", type: "number" },
              ]}
            />
            <FlexibleContentBuilder
              contentType="skill"
              experiences={initialData.experiences}
              skills={initialData.skills}
              certificates={initialData.certificates}
              skillCategories={initialData.skillCategories}
              contentPages={initialData.contentPages}
              projectBlocks={initialData.projectBlocks}
              projectMedia={initialData.projectMedia}
              onDirtyChange={setFlexibleBuilderDirty}
            />
          </div>
        );
      }
      case "certificates":
        return <FlexibleContentBuilder
          contentType="certificate"
          experiences={initialData.experiences}
          skills={initialData.skills}
          certificates={initialData.certificates}
          skillCategories={initialData.skillCategories}
          contentPages={initialData.contentPages}
          projectBlocks={initialData.projectBlocks}
          projectMedia={initialData.projectMedia}
          onDirtyChange={setFlexibleBuilderDirty}
        />;
      case "projects":
        return (
          <ProjectBuilder
            projects={initialData.projects}
            projectBlocks={initialData.projectBlocks}
            projectMedia={initialData.projectMedia}
            onDirtyChange={setProjectBuilderDirty}
            renderMediaManager={(projectId, referencedMediaIds) => (
              <ProjectMediaManager
                projectId={projectId}
                projects={initialData.projects}
                media={initialData.projectMedia}
                referencedMediaIds={referencedMediaIds}
              />
            )}
          />
        );
      case "messages":
        return <ContactMessages messages={initialData.messages} />;
      case "resume":
        return <ResumeManager settings={initialData.settings} />;
      case "settings":
        return <SiteSettingsManager settings={initialData.settings} />;
    }
  };

  return (
    <main className="admin-page">
      <header className="admin-topbar">
        <Link
          className="admin-brand"
          href="/"
          onClick={(event) => {
            if (isBuilderDirty(activeTab) &&
              !window.confirm("Discard your unsaved page or block changes and leave the dashboard?")) {
              event.preventDefault();
            }
          }}
        >
          QA/QC<span>.</span>
        </Link>
        <span className="admin-topbar-label"><i /> PRIVATE ADMIN / AUTHORIZED</span>
        <button className="admin-button admin-logout" type="button" onClick={() => void logout()}>
          <LogOut aria-hidden="true" size={14} /> Log out
        </button>
      </header>
      <div className="admin-shell">
        <aside className="admin-sidebar">
          <span className="admin-eyebrow">MANAGEMENT</span>
          <nav aria-label="Admin sections">
            {navigation.map(([id, label], index) => (
              <button
                className={`admin-nav-link${activeTab === id ? " admin-nav-link--active" : ""}`}
                key={id}
                type="button"
                onClick={() => changeTab(id)}
              >
                <span>0{index + 1}</span>{label}
                {id === "messages" && unreadCount > 0 && <b>{unreadCount}</b>}
              </button>
            ))}
          </nav>
          <p className="admin-sidebar-note">Professional facts are managed privately and published only after review.</p>
        </aside>
        <div className="admin-main-content">
          <div className="admin-mobile-tabs" role="tablist" aria-label="Admin sections">
            {navigation.map(([id, label]) => (
              <button
                aria-selected={activeTab === id}
                className={activeTab === id ? "active" : ""}
                key={id}
                role="tab"
                type="button"
                onClick={() => changeTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {tabContent()}
        </div>
      </div>
    </main>
  );
}
