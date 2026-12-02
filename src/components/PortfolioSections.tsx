import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Reveal, { RevealSection } from "@/components/Reveal";
import {
  getPublishedFlexiblePages,
  getPublishedProjects,
  type PublicRead,
  type PublicFlexiblePage,
} from "@/lib/public-data";
import type { Project } from "@/lib/database.types";

type PreviewCardItem = {
  id: string;
  title: string;
  description: string;
  href: string;
  imageUrl?: string | null;
  imageAlt?: string;
};

function PreviewCard({ item, index }: { item: PreviewCardItem; index: number }) {
  return (
    <Reveal className="content-preview-card" delay={0.12 + index * 0.08}>
      <div className="content-preview-card-image">
        {item.imageUrl ? (
          <Image
            src={item.imageUrl}
            alt={item.imageAlt || ""}
            fill
            sizes="(max-width: 700px) 100vw, (max-width: 1000px) 50vw, 33vw"
            unoptimized
          />
        ) : (
          <div className="content-preview-card-placeholder" aria-hidden="true">
            <span />
          </div>
        )}
      </div>
      <div className="content-preview-card-copy">
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <Link className="content-preview-card-link" href={item.href} prefetch={false}>
          View Details <ArrowUpRight aria-hidden="true" size={14} />
        </Link>
      </div>
    </Reveal>
  );
}

function PreviewCardGrid({ items }: { items: PreviewCardItem[] }) {
  return (
    <div className="content-preview-grid">
      {items.map((item, index) => <PreviewCard key={item.id} item={item} index={index} />)}
    </div>
  );
}

function SectionHeader({
  index,
  eyebrow,
  title,
  titleId,
  link,
}: {
  index: string;
  eyebrow: string;
  title: string;
  titleId: string;
  link?: { href: string; label: string };
}) {
  return (
    <Reveal className="portfolio-section-heading">
      <div>
        <span className="section-index">{index} / {eyebrow}</span>
        <h2 id={titleId}>{title}</h2>
      </div>
      {link && (
        <Link className="section-more" href={link.href} prefetch={false}>
          {link.label} <ArrowUpRight aria-hidden="true" size={15} />
        </Link>
      )}
    </Reveal>
  );
}

function ContentState({ state }: { state: "unconfigured" | "error" }) {
  return (
    <div className="content-state" role="status">
      <span className="state-mark" aria-hidden="true" />
      <p>
        {state === "unconfigured"
          ? "Portfolio data is being configured. Please check back soon."
          : "This information is temporarily unavailable. Please try again later."}
      </p>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="content-state">
      <span className="state-mark" aria-hidden="true" />
      <p>{label} will appear here once verified details are published.</p>
    </div>
  );
}

function FormattedDate({ value }: { value: string | null }) {
  if (!value) return null;
  return <>{new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`))}</>;
}

function renderState<T>(result: PublicRead<T>, emptyLabel: string) {
  if (result.status !== "ready") return <ContentState state={result.status} />;
  if (result.data.length === 0) return <EmptyState label={emptyLabel} />;
  return null;
}

export function EducationSection() {
  return (
    <RevealSection className="portfolio-section education-section" id="education" aria-labelledby="education-title">
      <div className="portfolio-section-inner">
        <SectionHeader index="02" eyebrow="EDUCATION" title="Study in progress." titleId="education-title" />
        <Reveal className="education-record" delay={0.12}>
          <span className="education-signal"><i /></span>
          <div>
            <span className="mono-label">CURRENT STATUS</span>
            <h3>Master&apos;s studies</h3>
            <p>In progress</p>
          </div>
          <span className="education-note">Additional details pending confirmation</span>
        </Reveal>
      </div>
    </RevealSection>
  );
}

function flexibleCard(item: PublicFlexiblePage): PreviewCardItem {
  const title = "job_title" in item.item ? item.item.job_title
    : "name" in item.item ? item.item.name : item.item.title;
  const image = item.media.find((media) =>
    media.id === item.page.cover_media_id && media.media_type === "image" && media.url);
  const route = item.page.content_type === "skill" ? "skills"
    : item.page.content_type === "certificate" ? "certificates" : "experience";
  return {
    id: item.page.id,
    title,
    description: item.page.summary || item.item.description,
    href: `/${route}/${encodeURIComponent(item.page.slug)}`,
    imageUrl: image?.url,
    imageAlt: image?.caption || `${title} cover`,
  };
}

export async function ExperienceSection({ preview = true }: { preview?: boolean }) {
  const result = await getPublishedFlexiblePages("experience");
  return (
    <RevealSection className="portfolio-section experience-section" id="experience" aria-labelledby="experience-title">
      <div className="portfolio-section-inner">
        <SectionHeader
          index="03"
          eyebrow="PROFESSIONAL EXPERIENCE"
          title="Experience, documented."
          titleId="experience-title"
        />
        {renderState(result, "Published experience")}
        {result.status === "ready" && result.data.length > 0 &&
          <PreviewCardGrid items={(preview ? result.data.slice(0, 3) : result.data).map(flexibleCard)} />}
      </div>
    </RevealSection>
  );
}

export async function SkillsSection({ preview = true }: { preview?: boolean }) {
  const result = await getPublishedFlexiblePages("skill");
  return (
    <RevealSection className="portfolio-section skills-section" id="skills" aria-labelledby="skills-title">
      <div className="portfolio-section-inner">
        <SectionHeader
          index="04"
          eyebrow="CAPABILITIES"
          title="Skills in practice."
          titleId="skills-title"
        />
        {result.status === "unconfigured" || result.status === "error"
          ? <ContentState state={result.status} />
          : result.data.length === 0
            ? <EmptyState label="Published skills" />
            : <PreviewCardGrid items={(preview ? result.data.slice(0, 3) : result.data).map(flexibleCard)} />}
      </div>
    </RevealSection>
  );
}

export async function CertificatesSection({ preview = true }: { preview?: boolean }) {
  const result = await getPublishedFlexiblePages("certificate");
  return (
    <RevealSection className="portfolio-section certificate-section" id="certificates" aria-labelledby="certificates-title">
      <div className="portfolio-section-inner">
        <SectionHeader
          index="05"
          eyebrow="CERTIFICATES"
          title="Credentials, verified."
          titleId="certificates-title"
        />
        {renderState(result, "Published certificates")}
        {result.status === "ready" && result.data.length > 0 &&
          <PreviewCardGrid items={(preview ? result.data.slice(0, 3) : result.data).map(flexibleCard)} />}
      </div>
    </RevealSection>
  );
}

function ProjectList({ projects }: { projects: (Project & { media: { id: string; media_type: string; url: string | null; file_name: string; file_path: string; caption: string; sort_order: number }[] })[] }) {
  return (
    <div className="project-list">
      {projects.map((project, index) => {
        const cover = project.media.find((media) => media.id === project.cover_media_id && media.media_type === "image" && media.url);
        const fallbackImage = project.media.find((media) => media.media_type === "image" && media.url);
        const image = cover ?? fallbackImage;

        return (
          <Reveal className="project-row" key={project.id} delay={0.12 + index * 0.08}>
            <div className="project-visual">
              {image?.url ? (
                <Image src={image.url} alt={image.caption || `${project.title} project image`} fill sizes="(max-width: 760px) 100vw, 42vw" unoptimized />
              ) : (
                <span className="project-visual-empty" aria-hidden="true">PROJECT / {String(index + 1).padStart(2, "0")}</span>
              )}
              <span className="project-visual-index">0{index + 1}</span>
            </div>
            <div className="project-copy">
              <span className="mono-label">{project.category || "PROJECT"} / DOCUMENTED</span>
              <h3>{project.title}</h3>
              <p>{project.description}</p>
              {(project.start_date || project.end_date) && (
                <span className="project-dates">
                  <FormattedDate value={project.start_date} />{project.end_date ? <> — <FormattedDate value={project.end_date} /></> : null}
                </span>
              )}
              <Link
                className="project-detail-link"
                href={`/projects/${encodeURIComponent(project.slug)}`}
                aria-label={`Read the ${project.title} project case study`}
              >
                Open case study <ArrowUpRight aria-hidden="true" size={13} />
              </Link>
              {project.media.length > 0 && (
                <div className="project-media-links">
                  {project.media.map((media) => media.url && (
                    <a href={media.url} key={media.id} target="_blank" rel="noreferrer">
                      {media.media_type === "document" ? "Supporting document" : media.media_type === "video" ? "View video" : "View image"}
                      <ArrowUpRight aria-hidden="true" size={12} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}

export async function ProjectsSection({ preview = true }: { preview?: boolean }) {
  const result = await getPublishedProjects();
  return (
    <RevealSection className="portfolio-section projects-section" id="projects" aria-labelledby="projects-title">
      <div className="portfolio-section-inner">
        <SectionHeader
          index="06"
          eyebrow="SELECTED PROJECTS"
          title="Work, with context."
          titleId="projects-title"
        />
        {renderState(result, "Published projects")}
        {result.status === "ready" && result.data.length > 0 && (
          preview ? (
            <PreviewCardGrid
              items={result.data.slice(0, 3).map((project) => {
                const image = project.media.find(
                  (media) => media.id === project.cover_media_id && media.media_type === "image" && media.url,
                ) ?? project.media.find((media) => media.media_type === "image" && media.url);
                return {
                  id: project.id,
                  title: project.title,
                  description: project.description,
                  href: `/projects/${encodeURIComponent(project.slug)}`,
                  imageUrl: image?.url,
                  imageAlt: image?.caption || `${project.title} project cover`,
                };
              })}
            />
          ) : <ProjectList projects={result.data} />
        )}
      </div>
    </RevealSection>
  );
}

export function PortfolioSectionIndex() {
  return (
    <div className="portfolio-index" aria-hidden="true">
      <span>QHSE / PORTFOLIO</span>
      <ArrowDownRight size={14} strokeWidth={1.3} />
    </div>
  );
}
