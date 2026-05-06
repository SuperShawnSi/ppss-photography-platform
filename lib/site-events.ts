export const ALLOWED_SITE_EVENT_TYPES = [
  "page_view",
  "photo_detail_view",
  "search_apply",
  "collection_open",
  "api_error",
  "r2_miss",
  "ai_metadata_suggestion_requested",
  "ai_metadata_suggestion_succeeded",
  "ai_metadata_suggestion_failed",
  "ai_metadata_field_applied",
  "ai_metadata_upload_completed",
] as const;

export type SiteEventType = (typeof ALLOWED_SITE_EVENT_TYPES)[number];

export type SiteEventInsert = {
  event_type: SiteEventType;
  path: string;
  metadata: Record<string, unknown>;
  request_ip?: string;
  user_agent?: string;
};

const EVENT_TYPE_SET = new Set<string>(ALLOWED_SITE_EVENT_TYPES);
const MAX_PATH_LENGTH = 300;
const MAX_USER_AGENT_LENGTH = 255;
const MAX_METADATA_BYTES = 4096;

export function isAllowedSiteEventType(value: unknown): value is SiteEventType {
  return typeof value === "string" && EVENT_TYPE_SET.has(value);
}

export function sanitizeSiteEventPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/")) return "/";
  if (trimmed.startsWith("//")) return "/";
  return trimmed.slice(0, MAX_PATH_LENGTH);
}

export function sanitizeSiteEventMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  try {
    const json = JSON.stringify(value);
    if (!json || json.length > MAX_METADATA_BYTES) {
      return {};
    }
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function sanitizeUserAgent(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_USER_AGENT_LENGTH);
}

export function getRequestIp(headers: Headers): string | undefined {
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
    headers.get("x-vercel-forwarded-for")?.split(",")[0],
  ];
  for (const candidate of candidates) {
    const normalized = candidate?.trim();
    if (normalized) {
      return normalized.slice(0, 128);
    }
  }
  return undefined;
}
