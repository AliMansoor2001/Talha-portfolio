export const storageBuckets = {
  project: "project-media",
  certificate: "certificates",
  resume: "resumes",
} as const;

export type StorageBucket = (typeof storageBuckets)[keyof typeof storageBuckets] | "portfolio-private";

export function bucketForUploadedPath(path: string): StorageBucket | null {
  if (path.startsWith("projects/")) return storageBuckets.project;
  if (path.startsWith("certificates/")) return storageBuckets.certificate;
  if (path.startsWith("resume/")) return storageBuckets.resume;
  return null;
}
