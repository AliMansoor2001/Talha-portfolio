import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import ProjectBlockRenderer, { ProjectMediaArchive } from "@/components/ProjectBlockRenderer";
import {
  getPublishedProjectBySlug,
  type PublicProjectDetail,
} from "@/lib/public-data";
import { getProjectCover, getUnplacedProjectMedia } from "@/lib/project-media-presentation";

type ProjectPageProps = {
  params: Promise<{ slug: string }>;
};

function formatProjectDate(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatProjectPeriod(startDate: string | null, endDate: string | null) {
  return [formatProjectDate(startDate), formatProjectDate(endDate)]
    .filter((value): value is string => Boolean(value))
    .join(" — ");
}

function ProjectCover({ project }: { project: PublicProjectDetail }) {
  const cover = getProjectCover(project.media, project.cover_media_id);

  return (
    <div className="project-detail-cover">
      {cover?.url ? (
        <Image
          src={cover.url}
          alt={cover.caption || `${project.title} project cover`}
          fill
          priority
          sizes="(max-width: 900px) 100vw, 52vw"
          unoptimized
        />
      ) : (
        <div className="project-detail-cover-placeholder" aria-hidden="true">
          <span>ENGINEERING / CASE STUDY</span>
          <i /><i /><i />
        </div>
      )}
      <span className="project-detail-cover-index" aria-hidden="true">
        PROJECT / {project.category || "RECORD"}
      </span>
    </div>
  );
}

function AdditionalMedia({ project }: { project: PublicProjectDetail }) {
  const assets = getUnplacedProjectMedia(project.media, project.blocks, project.cover_media_id);
  return <ProjectMediaArchive assets={assets} projectTitle={project.title} />;
}

function ProjectUnavailable({ configured }: { configured: boolean }) {
  return (
    <div className="project-detail-unavailable" role="status">
      <span className="project-block-kicker">PROJECT DATA / {configured ? "TEMPORARILY UNAVAILABLE" : "NOT CONFIGURED"}</span>
      <p>
        {configured
          ? "This case study could not be loaded right now. Please try again later."
          : "Project data is being configured. Please check back soon."}
      </p>
      <Link href="/#projects">Return to all projects <ArrowUpRight aria-hidden="true" size={14} /></Link>
    </div>
  );
}

function ProjectDetailLoading() {
  return (
    <div className="project-detail-loading" aria-hidden="true">
      <span />
      <div />
      <div />
    </div>
  );
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublishedProjectBySlug(slug);
  const project = result.status === "ready" ? result.data : null;

  if (result.status === "ready" && !project) notFound();
  if (!project) return { title: "Project case study" };

  return {
    title: `${project.title} | QA/QC Engineer`,
    description: project.description,
    alternates: {
      canonical: `/projects/${project.slug}`,
    },
  };
}

async function ProjectDetailContent({ params }: ProjectPageProps) {
  const { slug } = await params;
  const result = await getPublishedProjectBySlug(slug);
  if (result.status === "ready" && !result.data) notFound();

  return (
    <div className="project-detail-shell">
      <Link className="project-back-link" href="/#projects">
        <ArrowLeft aria-hidden="true" size={14} /> All projects
      </Link>
      {result.status !== "ready" ? (
        <ProjectUnavailable configured={result.status === "error"} />
      ) : result.data ? (
        <article>
          <header className="project-detail-hero">
            <div className="project-detail-intro">
              <span className="project-block-kicker">CASE STUDY / {result.data.category || "PROJECT"}</span>
              <h1>{result.data.title}</h1>
              <p>{result.data.description}</p>
              <div className="project-detail-facts">
                {result.data.category && (
                  <div>
                    <span>CLASSIFICATION</span>
                    <strong>{result.data.category}</strong>
                  </div>
                )}
                {(result.data.start_date || result.data.end_date) && (
                  <div>
                    <span>PROJECT PERIOD</span>
                    <strong>{formatProjectPeriod(result.data.start_date, result.data.end_date)}</strong>
                  </div>
                )}
                <div>
                  <span>RECORD</span>
                  <strong>Published case study</strong>
                </div>
              </div>
            </div>
            <ProjectCover project={result.data} />
          </header>

          {result.data.blocks.length > 0 ? (
            <ProjectBlockRenderer blocks={result.data.blocks} media={result.data.media} />
          ) : (
            <section className="project-detail-empty">
              <span className="project-block-kicker">CASE STUDY / CONTENT IN PROGRESS</span>
              <p>Additional case study details have not been published yet.</p>
            </section>
          )}
          <AdditionalMedia project={result.data} />
          <footer className="project-detail-end">
            <span>END OF PROJECT RECORD</span>
            <Link href="/#projects">Back to projects <ArrowUpRight aria-hidden="true" size={14} /></Link>
          </footer>
        </article>
      ) : null}
    </div>
  );
}

export default function ProjectDetailPage({ params }: ProjectPageProps) {
  return (
    <>
      <Suspense fallback={<div className="project-header-fallback" aria-hidden="true" />}>
        <Header />
      </Suspense>
      <main className="project-detail-main">
        <Suspense fallback={<ProjectDetailLoading />}>
          <ProjectDetailContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
