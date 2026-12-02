export const ADMIN_SESSION_DURATION_MS = 3 * 60 * 60 * 1000;

export function getAdminSessionExpiresAt(authTime: unknown): number | null {
  if (typeof authTime !== "number" || !Number.isSafeInteger(authTime) || authTime <= 0) {
    return null;
  }

  // Supabase keeps auth_time stable when refreshing tokens, so activity cannot extend this deadline.
  return authTime * 1000 + ADMIN_SESSION_DURATION_MS;
}

export function isAdminSessionExpired(authTime: unknown, now = Date.now()): boolean {
  const expiresAt = getAdminSessionExpiresAt(authTime);
  return expiresAt === null || now >= expiresAt;
}
