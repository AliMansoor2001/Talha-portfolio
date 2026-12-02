"use client";

import Image from "next/image";
import type { ProjectBlock, ProjectMedia } from "@/lib/database.types";

type RenderableMedia = ProjectMedia & { url: string | null };
type ProjectBlockRendererProps = {
  blocks: ProjectBlock[];
  media: RenderableMedia[];
};

export function ProjectMediaArchive({
  assets,
  projectTitle,
  heading = "Additional project media",
}: {
  assets: RenderableMedia[];
  projectTitle: string;
  heading?: string;
}) {
  if (assets.length === 0) return null;

  return (
    <section className="project-additional-media" aria-label={heading}>
      <div className="project-additional-heading">
        <span className="project-block-kicker">
          MEDIA ARCHIVE / {String(assets.length).padStart(2, "0")}
        </span>
        <h2>{heading}</h2>
      </div>
      <div className="project-additional-grid">
        {assets.map((asset) => (
          <article className="project-additional-item" key={asset.id}>
            {asset.media_type === "image" && asset.url ? (
              <a className="project-additional-image" href={asset.url} target="_blank" rel="noreferrer">
                <Image
                  src={asset.url}
                  alt={asset.caption || `${projectTitle} project image`}
                  fill
                  sizes="(max-width: 760px) 100vw, 40vw"
                  unoptimized
                />
              </a>
            ) : asset.media_type === "video" && asset.url ? (
              <video controls preload="metadata" playsInline src={asset.url}>
                Your browser does not support embedded video.
              </video>
            ) : null}
            <div className="project-additional-meta">
              <span>{asset.media_type.toUpperCase()} / {asset.file_name}</span>
              {asset.media_type === "document" && asset.url && (
                <a href={asset.url} target="_blank" rel="noreferrer">
                  Open document <span aria-hidden="true">↗</span>
                </a>
              )}
              {asset.caption && <p>{asset.caption}</p>}
              {!asset.url && <p>Asset temporarily unavailable.</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function UnavailableMedia() {
  return (
    <div className="project-block-media-unavailable" role="status">
      Asset temporarily unavailable.
    </div>
  );
}

function ProjectImage({
  asset,
  alt,
}: {
  asset: RenderableMedia;
  alt: string;
}) {
  if (!asset.url) return <UnavailableMedia />;

  return (
    <div className="project-block-image">
      <Image
        src={asset.url}
        alt={alt}
        fill
        sizes="(max-width: 760px) 100vw, 78vw"
        unoptimized
      />
    </div>
  );
}

function findMedia(media: RenderableMedia[], id: string, type?: ProjectMedia["media_type"]) {
  return media.find((asset) => asset.id === id && (!type || asset.media_type === type));
}

export default function ProjectBlockRenderer({
  blocks,
  media,
}: ProjectBlockRendererProps) {
  return (
    <div className="project-blocks">
      {blocks.map((block) => {
        switch (block.type) {
          case "text":
            return (
              <section className="project-block project-block-text" key={block.id}>
                {block.content.heading && <h2>{block.content.heading}</h2>}
                <p>{block.content.body}</p>
              </section>
            );
          case "image": {
            const asset = findMedia(media, block.content.media_id, "image");
            if (!asset) return null;
            return (
              <figure className="project-block project-block-single-image" key={block.id}>
                <ProjectImage asset={asset} alt={block.content.alt_text} />
                {(block.content.caption || asset.caption) && (
                  <figcaption>{block.content.caption || asset.caption}</figcaption>
                )}
              </figure>
            );
          }
          case "gallery": {
            const assets = block.content.media_ids
              .map((id) => findMedia(media, id, "image"))
              .filter((asset): asset is RenderableMedia => Boolean(asset));
            if (assets.length === 0) return null;
            return (
              <figure className="project-block project-block-gallery-wrap" key={block.id}>
                <div className="project-block-gallery">
                  {assets.map((asset) => (
                    <figure className="project-block-gallery-item" key={asset.id}>
                      <ProjectImage
                        asset={asset}
                        alt={asset.caption || "Project gallery image"}
                      />
                      {asset.caption && <figcaption>{asset.caption}</figcaption>}
                    </figure>
                  ))}
                </div>
                {block.content.caption && <figcaption>{block.content.caption}</figcaption>}
              </figure>
            );
          }
          case "video": {
            const asset = findMedia(media, block.content.media_id, "video");
            if (!asset) return null;
            return (
              <figure className="project-block project-block-video" key={block.id}>
                {asset.url ? (
                  <video controls preload="metadata" playsInline src={asset.url}>
                    Your browser does not support embedded video.
                  </video>
                ) : (
                  <UnavailableMedia />
                )}
                {(block.content.caption || asset.caption) && (
                  <figcaption>{block.content.caption || asset.caption}</figcaption>
                )}
              </figure>
            );
          }
          case "specifications":
            return (
              <section className="project-block project-block-specifications" key={block.id}>
                <span className="project-block-kicker">TECHNICAL RECORD</span>
                <dl>
                  {block.content.items.map((item, index) => (
                    <div className="project-specification" key={`${block.id}-${index}`}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          case "document": {
            const asset = findMedia(media, block.content.media_id, "document");
            if (!asset) return null;
            return (
              <section className="project-block project-block-document" key={block.id}>
                <span className="project-block-kicker">SUPPORTING DOCUMENT</span>
                <div>
                  <h2>{block.content.title}</h2>
                  {block.content.description && <p>{block.content.description}</p>}
                </div>
                {asset.url ? (
                  <a href={asset.url} target="_blank" rel="noreferrer">
                    View document <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <UnavailableMedia />
                )}
              </section>
            );
          }
          case "highlight":
            return (
              <aside className="project-block project-block-highlight" key={block.id}>
                <span className="project-block-kicker">FIELD NOTE</span>
                {block.content.heading && <h2>{block.content.heading}</h2>}
                <p>{block.content.body}</p>
              </aside>
            );
          case "divider":
            return block.content.variant === "line" ? (
              <hr className="project-block-divider" key={block.id} />
            ) : (
              <div className="project-block-spacer" aria-hidden="true" key={block.id} />
            );
        }
      })}
    </div>
  );
}
