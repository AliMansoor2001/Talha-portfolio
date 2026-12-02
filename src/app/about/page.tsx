import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import ProjectBlockRenderer, { ProjectMediaArchive } from "@/components/ProjectBlockRenderer";
import { getPublishedAboutPage, type PublicAboutPage } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "About | QA/QC Engineer",
  description: "Professional profile and background.",
};

function AboutEmptyState({ message }: { message: string }) {
  return (
    <div className="project-detail-unavailable" role="status">
      <span className="project-block-kicker">ABOUT / PROFILE</span>
      <p>{message}</p>
    </div>
  );
}

function blockUsesMedia(block: PublicAboutPage["blocks"][number], mediaId: string) {
  if (block.type === "image" || block.type === "video" || block.type === "document") {
    return block.content.media_id === mediaId;
  }
  return block.type === "gallery" && block.content.media_ids.includes(mediaId);
}

async function AboutContent() {
  const result = await getPublishedAboutPage();
  const page = result.status === "ready" ? result.data : null;
  const portrait = page?.media.find((media) =>
    media.id === page.page.cover_media_id && media.media_type === "image" && media.url);

  return (
    <main className="project-detail-main">
      <div className="project-detail-shell">
        <Link className="project-back-link" href="/">
          <ArrowLeft aria-hidden="true" size={14} /> Back to portfolio
        </Link>
        {result.status !== "ready" ? (
          <AboutEmptyState message="About information is temporarily unavailable." />
        ) : !page ? (
          <AboutEmptyState message="About information has not been published yet." />
        ) : (
          <article>
            <header className="project-detail-hero">
              <div className="project-detail-intro">
                <span className="project-block-kicker">ABOUT / PROFESSIONAL PROFILE</span>
                <h1>{page.page.title}</h1>
                {page.page.summary && <p>{page.page.summary}</p>}
              </div>
              <div className="project-detail-cover">
                {portrait?.url ? (
                  <Image
                    src={portrait.url}
                    alt={portrait.caption || `${page.page.title} portrait`}
                    fill
                    priority
                    sizes="(max-width: 900px) 100vw, 52vw"
                    unoptimized
                  />
                ) : (
                  <div className="project-detail-cover-placeholder" aria-hidden="true">
                    <span>PORTRAIT / NOT ADDED</span>
                    <i /><i /><i />
                  </div>
                )}
              </div>
            </header>
            {page.blocks.length ? (
              <ProjectBlockRenderer blocks={page.blocks} media={page.media} />
            ) : (
              <section className="project-detail-empty">
                <span className="project-block-kicker">ABOUT / CONTENT IN PROGRESS</span>
                <p>Additional background has not been published yet.</p>
              </section>
            )}
            <ProjectMediaArchive
              assets={page.media.filter((item) =>
                item.id !== page.page.cover_media_id &&
                !page.blocks.some((block) => blockUsesMedia(block, item.id)))}
              projectTitle={page.page.title}
              heading="Additional profile media"
            />
          </article>
        )}
      </div>
    </main>
  );
}

function AboutLoading() {
  return (
    <main className="project-detail-main">
      <div className="project-detail-shell">
        <div className="project-detail-loading" aria-hidden="true"><span /><div /><div /></div>
      </div>
    </main>
  );
}

export default function AboutPage() {
  return (
    <>
      <Suspense fallback={<div className="project-header-fallback" aria-hidden="true" />}>
        <Header />
      </Suspense>
      <Suspense fallback={<AboutLoading />}>
        <AboutContent />
      </Suspense>
      <Footer />
    </>
  );
}
