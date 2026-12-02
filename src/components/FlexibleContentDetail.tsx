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
  getPublishedFlexiblePageBySlug,
} from "@/lib/public-data";
import type { FlexibleDetailContentType } from "@/lib/database.types";
import type { PublicFlexiblePage } from "@/lib/public-data";

type Props = { contentType: FlexibleDetailContentType; params: Promise<{ slug: string }> };
type BodyProps = { contentType: FlexibleDetailContentType; slug: string };

function pageTitle(page: PublicFlexiblePage) {
  if ("job_title" in page.item) return page.item.job_title;
  if ("category_id" in page.item) return page.item.name;
  return page.item.title;
}

function pageDescription(page: PublicFlexiblePage) {
  return page.page.summary || page.item.description;
}

function pageContext(page: PublicFlexiblePage) {
  if ("job_title" in page.item) return page.item.company_name;
  if ("category_id" in page.item) return page.item.category?.name ?? "Professional skill";
  return page.item.issuer;
}

function blockUsesMedia(block: PublicFlexiblePage["blocks"][number], mediaId: string) {
  if (block.type === "image" || block.type === "video" || block.type === "document") {
    return block.content.media_id === mediaId;
  }
  return block.type === "gallery" && block.content.media_ids.includes(mediaId);
}

function formatDate(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function ContentUnavailable({ configured }: { configured: boolean }) {
  return (
    <div className="project-detail-unavailable" role="status">
      <span className="project-block-kicker">
        CONTENT / {configured ? "TEMPORARILY UNAVAILABLE" : "NOT CONFIGURED"}
      </span>
      <p>
        {configured
          ? "This page could not be loaded right now. Please try again later."
          : "Portfolio data is being configured. Please check back soon."}
      </p>
    </div>
  );
}

export async function getFlexibleContentMetadata(
  contentType: FlexibleDetailContentType,
  slug: string,
): Promise<Metadata> {
  const result = await getPublishedFlexiblePageBySlug(contentType, slug);
  if (result.status === "ready") {
    if (!result.data) notFound();
    const page = result.data;
    const canonicalPath = `/${contentType === "skill" ? "skills" : contentType === "certificate" ? "certificates" : "experience"}/${page.page.slug}`;
    return {
      title: `${pageTitle(page)} | QA/QC Engineer`,
      description: pageDescription(page),
      alternates: { canonical: canonicalPath },
    };
  }
  return {
    title: "Portfolio detail",
  };
}

async function FlexibleContentBody({
  contentType,
  slug,
}: BodyProps) {
  const result = await getPublishedFlexiblePageBySlug(contentType, slug);
  if (result.status === "ready" && !result.data) notFound();
  const sectionId = contentType === "skill" ? "skills"
    : contentType === "certificate" ? "certificates" : "experience";
  const detail = result.status === "ready" ? result.data : null;
  const cover = detail?.media.find((item) =>
    item.id === detail.page.cover_media_id && item.media_type === "image" && item.url);

  return (
    <div className="project-detail-shell">
          <Link className="project-back-link" href={`/#${sectionId}`}>
            <ArrowLeft aria-hidden="true" size={14} /> Back to {contentType === "skill" ? "skill"
              : contentType === "certificate" ? "certificate" : "experience"} cards
          </Link>
          {result.status !== "ready" ? (
            <ContentUnavailable configured={result.status === "error"} />
          ) : detail ? (
            <article>
              <header className="project-detail-hero">
                <div className="project-detail-intro">
                  <span className="project-block-kicker">
                    {contentType.toUpperCase()} / DETAIL RECORD
                  </span>
                  <h1>{pageTitle(detail)}</h1>
                  <p>{pageDescription(detail)}</p>
                  <div className="project-detail-facts">
                    <div>
                      <span>{contentType === "skill" ? "DISCIPLINE" : "ORGANIZATION"}</span>
                      <strong>{pageContext(detail)}</strong>
                    </div>
                    {contentType === "experience" && "start_date" in detail.item && (
                      <div>
                        <span>PERIOD</span>
                        <strong>
                          {formatDate(detail.item.start_date)}
                          {" — "}
                          {detail.item.is_current
                            ? "Present"
                            : formatDate(detail.item.end_date) ?? "Not specified"}
                        </strong>
                      </div>
                    )}
                    {contentType === "certificate" && "issue_date" in detail.item && (
                      <div>
                        <span>ISSUED</span>
                        <strong>{formatDate(detail.item.issue_date) ?? "Not specified"}</strong>
                      </div>
                    )}
                    <div>
                      <span>RECORD</span>
                      <strong>Published detail page</strong>
                    </div>
                  </div>
                </div>
                <div className="project-detail-cover">
                  {cover?.url ? (
                    <Image
                      src={cover.url}
                      alt={cover.caption || `${pageTitle(detail)} cover`}
                      fill
                      priority
                      sizes="(max-width: 900px) 100vw, 52vw"
                      unoptimized
                    />
                  ) : (
                    <div className="project-detail-cover-placeholder" aria-hidden="true">
                      <span>{contentType.toUpperCase()} / RECORD</span>
                      <i /><i /><i />
                    </div>
                  )}
                  <span className="project-detail-cover-index" aria-hidden="true">
                    {contentType.toUpperCase()} / {pageContext(detail)}
                  </span>
                </div>
              </header>

              {"description" in detail.item && detail.item.description &&
                detail.item.description !== detail.page.summary && (
                  <section className="project-block project-block-text">
                    <h2>Overview</h2>
                    <p>{detail.item.description}</p>
                  </section>
                )}
              {"achievements" in detail.item && detail.item.achievements.length > 0 && (
                <section className="project-block project-block-text">
                  <h2>Responsibilities and achievements</h2>
                  <ul className="experience-achievements">
                    {detail.item.achievements.map((achievement) => (
                      <li key={achievement}>{achievement}</li>
                    ))}
                  </ul>
                </section>
              )}
              {"url" in detail.item && detail.item.url && (
                <section className="project-block project-block-document">
                  <span className="project-block-kicker">CERTIFICATE ATTACHMENT</span>
                  <div><h2>{detail.item.file_name || "Certificate document"}</h2></div>
                  <a href={detail.item.url} target="_blank" rel="noreferrer">
                    View document <ArrowUpRight aria-hidden="true" size={14} />
                  </a>
                </section>
              )}
              {detail.blocks.length > 0 ? (
                <ProjectBlockRenderer blocks={detail.blocks} media={detail.media} />
              ) : (
                <section className="project-detail-empty">
                  <span className="project-block-kicker">DETAIL PAGE / CONTENT IN PROGRESS</span>
                  <p>Additional details have not been published yet.</p>
                </section>
              )}
              <ProjectMediaArchive
                assets={detail.media.filter((item) =>
                  item.id !== detail.page.cover_media_id &&
                  !detail.blocks.some((block) => blockUsesMedia(block, item.id)))}
                projectTitle={pageTitle(detail)}
                heading="Additional page media"
              />
              <footer className="project-detail-end">
                <span>END OF CONTENT RECORD</span>
                <Link href={`/#${sectionId}`}>Back to cards <ArrowUpRight aria-hidden="true" size={14} /></Link>
              </footer>
            </article>
          ) : null}
    </div>
  );
}

async function FlexibleContentRequest({
  contentType,
  params,
}: Props) {
  const { slug } = await params;
  return <FlexibleContentBody contentType={contentType} slug={slug} />;
}

function ContentDetailLoading() {
  return (
    <div className="project-detail-loading" aria-hidden="true">
      <span />
      <div />
      <div />
    </div>
  );
}

export default function FlexibleContentDetail({ contentType, params }: Props) {
  return (
    <>
      <Suspense fallback={<div className="project-header-fallback" aria-hidden="true" />}>
        <Header />
      </Suspense>
      <main className="project-detail-main">
        <Suspense fallback={<ContentDetailLoading />}>
          <FlexibleContentRequest contentType={contentType} params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
