type EnvLike = Record<string, string | undefined>;

export type UploadRuntimeConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  r2Endpoint: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2BucketName: string;
  r2PublicBucketName: string;
  r2PrivateBucketName: string;
  r2PhotoDir: string;
  r2ThumbnailDir: string;
  r2CacheControl: string;
  r2SignedUrlTtlSeconds: number;
};

export function getUploadRuntimeConfig(env: EnvLike): UploadRuntimeConfig {
  const supabaseUrl = readRequiredEnv(env, "NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = readRequiredEnv(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const r2AccountId = readRequiredEnv(env, "R2_ACCOUNT_ID");
  const r2AccessKeyId = readRequiredEnv(env, "R2_ACCESS_KEY_ID");
  const r2SecretAccessKey = readRequiredEnv(env, "R2_SECRET_ACCESS_KEY");
  const r2BucketName = readRequiredEnv(env, "R2_BUCKET_NAME");
  const r2PublicBucketName = (env.R2_PUBLIC_BUCKET_NAME ?? r2BucketName).trim();
  const r2PrivateBucketName = (env.R2_PRIVATE_BUCKET_NAME ?? r2BucketName).trim();
  const r2PhotoDir = normalizeFolder(env.R2_PHOTO_DIR ?? "photos");
  const r2ThumbnailDir = normalizeFolder(env.R2_THUMBNAIL_DIR ?? "thumbnails");
  const r2CacheControl = (env.R2_CACHE_CONTROL ?? "public, max-age=31536000, immutable").trim();
  const r2SignedUrlTtlSeconds = parseSignedUrlTtl(env.R2_SIGNED_URL_TTL_SECONDS);

  ensureValidAbsoluteUrl(supabaseUrl, "INVALID_SUPABASE_URL");
  const r2Endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com`;
  ensureValidAbsoluteUrl(r2Endpoint, "INVALID_R2_ENDPOINT");
  if (!r2CacheControl) {
    throw new Error("INVALID_R2_CACHE_CONTROL");
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    r2Endpoint,
    r2AccessKeyId,
    r2SecretAccessKey,
    r2BucketName,
    r2PublicBucketName,
    r2PrivateBucketName,
    r2PhotoDir,
    r2ThumbnailDir,
    r2CacheControl,
    r2SignedUrlTtlSeconds,
  };
}

function readRequiredEnv(env: EnvLike, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`MISSING_ENV_${name}`);
  }
  return value;
}

function ensureValidAbsoluteUrl(value: string, errorCode: string): void {
  try {
    const parsed = new URL(value);
    if (!parsed.protocol.startsWith("http")) {
      throw new Error("unsupported");
    }
  } catch {
    throw new Error(errorCode);
  }
}

function normalizeFolder(raw: string): string {
  const normalized = raw.trim().replace(/^\/+|\/+$/g, "");
  if (!normalized) {
    throw new Error("INVALID_R2_FOLDER");
  }
  return normalized;
}

function parseSignedUrlTtl(raw: string | undefined): number {
  const fallback = 600;
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(900, Math.max(300, Math.floor(parsed)));
}
