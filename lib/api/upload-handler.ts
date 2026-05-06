import { photoUploadInputSchema } from "../validators/photo";
import { fail, ok } from "./response";

type UploadPayload = {
  title: string;
  categoryId: string;
  collectionIds?: string[];
  location?: string;
  originalImage: File;
  thumbnailImage: File;
  blurDataURL: string;
  width: number;
  height: number;
  aspectRatio: number;
  tags?: string[];
  exif?: {
    make?: string;
    model?: string;
    lens?: string;
    focalLength?: string;
    aperture?: string;
    shutterSpeed?: string;
    iso?: number;
    takenAt?: string;
  };
  description?: string;
  isPublished?: boolean;
  photoDir?: string;
  thumbnailDir?: string;
};

type UploadDeps = {
  requireAuth: () => Promise<{ user: { id: string } } | null>;
  uploadImage: (input: { key: string; body: Buffer; contentType: string }) => Promise<{ key: string }>;
  uploadThumbnail: (input: { key: string; body: Buffer; contentType: string }) => Promise<{ key: string }>;
  insertPhoto: (input: {
    title: string;
    categoryId: string;
    collectionIds?: string[];
    location?: string;
    r2Key: string;
    thumbnailKey: string;
    blurDataURL: string;
    width: number;
    height: number;
    aspectRatio: number;
    tags?: string[];
    make?: string;
    model?: string;
    lens?: string;
    focalLength?: string;
    aperture?: string;
    shutterSpeed?: string;
    iso?: number;
    takenAt?: string;
    description?: string;
    isPublished: boolean;
  }) => Promise<{ id: string }>;
};

export async function handleUpload(payload: UploadPayload, deps: UploadDeps) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const normalizedExif = normalizeExif(payload.exif);

  const parsed = photoUploadInputSchema.safeParse({
    title: payload.title,
    categoryId: payload.categoryId,
    location: payload.location,
    description: payload.description,
    isPublished: payload.isPublished,
    width: payload.width,
    height: payload.height,
    aspectRatio: payload.aspectRatio,
    blurDataURL: payload.blurDataURL,
    ...normalizedExif,
  });

  if (!parsed.success) {
    return fail(400, "INVALID_PAYLOAD");
  }

  if (!payload.originalImage || !payload.thumbnailImage) {
    return fail(400, "MISSING_IMAGE_FILES");
  }

  const id = crypto.randomUUID();
  const photoDir = normalizeDir(payload.photoDir ?? "photos");
  const thumbnailDir = normalizeDir(payload.thumbnailDir ?? "thumbnails");
  const originalKey = `${photoDir}/${id}.webp`;
  const thumbnailKey = `${thumbnailDir}/${id}_thumb.webp`;

  const originalBuffer = Buffer.from(await payload.originalImage.arrayBuffer());
  const thumbnailBuffer = Buffer.from(await payload.thumbnailImage.arrayBuffer());

  await deps.uploadImage({
    key: originalKey,
    body: originalBuffer,
    contentType: payload.originalImage.type || "image/webp",
  });

  await deps.uploadThumbnail({
    key: thumbnailKey,
    body: thumbnailBuffer,
    contentType: payload.thumbnailImage.type || "image/webp",
  });

  const photo = await deps.insertPhoto({
    title: parsed.data.title,
    categoryId: parsed.data.categoryId,
    collectionIds: payload.collectionIds,
    location: parsed.data.location,
    description: parsed.data.description,
    isPublished: parsed.data.isPublished,
    blurDataURL: parsed.data.blurDataURL,
    width: parsed.data.width,
    height: parsed.data.height,
    aspectRatio: parsed.data.aspectRatio,
    tags: payload.tags,
    make: parsed.data.make,
    model: parsed.data.model,
    lens: parsed.data.lens,
    focalLength: parsed.data.focalLength,
    aperture: parsed.data.aperture,
    shutterSpeed: parsed.data.shutterSpeed,
    iso: parsed.data.iso,
    takenAt: parsed.data.takenAt,
    r2Key: originalKey,
    thumbnailKey,
  });

  return ok({ id: photo.id }, 201);
}

function normalizeDir(raw: string): string {
  return raw.replace(/^\/+|\/+$/g, "");
}

function normalizeExif(
  exif:
    | {
        make?: string;
        model?: string;
        lens?: string;
        focalLength?: string;
        aperture?: string;
        shutterSpeed?: string;
        iso?: number;
        takenAt?: string;
      }
    | undefined,
) {
  if (!exif) {
    return undefined;
  }

  const make = trimTo(exif.make, 100);
  const model = trimTo(exif.model, 100);
  const lens = trimTo(exif.lens, 100);
  const focalLength = trimTo(exif.focalLength, 20);
  const aperture = trimTo(exif.aperture, 10);
  const shutterSpeed = trimTo(exif.shutterSpeed, 20);

  const iso =
    typeof exif.iso === "number" && Number.isFinite(exif.iso) && exif.iso >= 0 ? Math.round(exif.iso) : undefined;

  let takenAt: string | undefined;
  if (typeof exif.takenAt === "string" && exif.takenAt.trim()) {
    const parsedDate = new Date(exif.takenAt);
    takenAt = Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate.toISOString();
  }

  return {
    make,
    model,
    lens,
    focalLength,
    aperture,
    shutterSpeed,
    iso,
    takenAt,
  };
}

function trimTo(value: string | undefined, max: number) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}
