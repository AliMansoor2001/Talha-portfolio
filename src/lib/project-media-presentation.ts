import type { ProjectBlock, ProjectMedia } from "@/lib/database.types";

export type ProjectMediaWithUrl = ProjectMedia & { url: string | null };
type UsableProjectCover = ProjectMediaWithUrl & { url: string };

export function getProjectCover(
  media: readonly ProjectMediaWithUrl[],
  coverMediaId: string | null,
): UsableProjectCover | undefined {
  return media.find(
    (asset): asset is UsableProjectCover =>
      asset.id === coverMediaId && asset.media_type === "image" && Boolean(asset.url),
  ) ?? media.find(
    (asset): asset is UsableProjectCover =>
      asset.media_type === "image" && Boolean(asset.url),
  );
}

export function getUnplacedProjectMedia(
  media: readonly ProjectMediaWithUrl[],
  blocks: readonly ProjectBlock[],
  coverMediaId: string | null,
  useAutomaticCover = true,
) {
  const cover = useAutomaticCover
    ? getProjectCover(media, coverMediaId)
    : media.find((asset) =>
        asset.id === coverMediaId && asset.media_type === "image" && Boolean(asset.url));
  const placedIds = new Set<string>(cover ? [cover.id] : []);
  for (const block of blocks) {
    switch (block.type) {
      case "image":
      case "video":
      case "document":
        placedIds.add(block.content.media_id);
        break;
      case "gallery":
        block.content.media_ids.forEach((id) => placedIds.add(id));
        break;
    }
  }
  return media.filter((asset) => !placedIds.has(asset.id));
}
