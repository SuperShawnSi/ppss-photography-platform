const textEncoder = new TextEncoder();

export const ACCESS_INVITE_DEFAULT_HOURS = 72;
export const ACCESS_INVITE_MIN_HOURS = 1;
export const ACCESS_INVITE_MAX_HOURS = 14 * 24;
export const ACCESS_INVITE_DEFAULT_MAX_USES = 3;
export const ACCESS_INVITE_MIN_MAX_USES = 1;
export const ACCESS_INVITE_MAX_MAX_USES = 20;

export type AccessInviteStatus = "active" | "revoked" | "expired" | "exhausted";

type AccessInviteState = {
  max_uses: number;
  used_count: number;
  expires_at: string;
  revoked_at: string | null;
};

export function clampInviteHours(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return ACCESS_INVITE_DEFAULT_HOURS;
  return Math.min(ACCESS_INVITE_MAX_HOURS, Math.max(ACCESS_INVITE_MIN_HOURS, Math.floor(parsed)));
}

export function clampInviteMaxUses(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return ACCESS_INVITE_DEFAULT_MAX_USES;
  return Math.min(ACCESS_INVITE_MAX_MAX_USES, Math.max(ACCESS_INVITE_MIN_MAX_USES, Math.floor(parsed)));
}

export function sanitizeInviteLabel(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().slice(0, 80);
  return normalized || null;
}

export function normalizeInviteBaseUrl(raw: string | undefined) {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const unquoted = trimmed.replace(/^['"]|['"]$/g, "");
  try {
    const url = new URL(unquoted);
    return url.origin;
  } catch {
    return null;
  }
}

export function deriveInviteStatus(invite: AccessInviteState, now = Date.now()): AccessInviteStatus {
  if (invite.revoked_at) return "revoked";
  const expiresAtMs = new Date(invite.expires_at).getTime();
  if (Number.isFinite(expiresAtMs) && expiresAtMs <= now) return "expired";
  if (invite.used_count >= invite.max_uses) return "exhausted";
  return "active";
}

export function createAccessInviteToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64url");
}

export async function hashAccessInviteToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(token.trim()));
  const bytes = new Uint8Array(digest);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
