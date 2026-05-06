export const ADMIN_SESSION_COOKIE = "admin_session_started_at";
export const ADMIN_SESSION_TTL_SECONDS = 2 * 24 * 60 * 60;
export const ADMIN_SESSION_TTL_MS = ADMIN_SESSION_TTL_SECONDS * 1000;

export function isAdminSessionFresh(raw: string | undefined): boolean {
  if (!raw) return false;
  const startedAt = Number(raw);
  if (!Number.isFinite(startedAt)) return false;
  return Date.now() - startedAt <= ADMIN_SESSION_TTL_MS;
}
