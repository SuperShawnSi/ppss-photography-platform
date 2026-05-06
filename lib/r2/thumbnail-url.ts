const THUMBNAIL_VERSION = (process.env.NEXT_PUBLIC_THUMBNAIL_VERSION ?? "").trim();

export function buildPublicThumbnailUrl(previewKey: string | null | undefined): string | null {
  if (!previewKey) return null;
  const publicDomain = (process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? "").trim();
  if (!publicDomain) return null;

  const base = `https://${publicDomain}/${previewKey}`;
  if (!THUMBNAIL_VERSION) return base;
  return `${base}?v=${encodeURIComponent(THUMBNAIL_VERSION)}`;
}
