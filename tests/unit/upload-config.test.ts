import { describe, expect, it } from "vitest";
import { getUploadRuntimeConfig } from "../../lib/api/upload-config";

describe("getUploadRuntimeConfig", () => {
  it("returns normalized config when env is valid", () => {
    const config = getUploadRuntimeConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      R2_ACCOUNT_ID: "abc123",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET_NAME: "photos",
    });

    expect(config.r2Endpoint).toBe("https://abc123.r2.cloudflarestorage.com");
    expect(config.supabaseUrl).toBe("https://example.supabase.co");
    expect(config.r2PhotoDir).toBe("photos");
    expect(config.r2ThumbnailDir).toBe("thumbnails");
    expect(config.r2CacheControl).toBe("public, max-age=31536000, immutable");
  });

  it("supports custom folder and cache settings", () => {
    const config = getUploadRuntimeConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      R2_ACCOUNT_ID: "abc123",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET_NAME: "photos",
      R2_PHOTO_DIR: "/photos/",
      R2_THUMBNAIL_DIR: "/thumbnails/",
      R2_CACHE_CONTROL: "public, max-age=86400",
    });

    expect(config.r2PhotoDir).toBe("photos");
    expect(config.r2ThumbnailDir).toBe("thumbnails");
    expect(config.r2CacheControl).toBe("public, max-age=86400");
  });

  it("throws explicit error for missing env", () => {
    expect(() => getUploadRuntimeConfig({})).toThrowError(/MISSING_ENV_NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("throws explicit error for invalid r2 endpoint parts", () => {
    expect(() =>
      getUploadRuntimeConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
        R2_ACCOUNT_ID: "R2 Account Token",
        R2_ACCESS_KEY_ID: "key",
        R2_SECRET_ACCESS_KEY: "secret",
        R2_BUCKET_NAME: "photos",
      }),
    ).toThrowError(/INVALID_R2_ENDPOINT/);
  });
});
