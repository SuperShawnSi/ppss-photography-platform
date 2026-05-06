import { NextResponse } from "next/server";
import { DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { deletePhoto, getPhotoById, updatePhoto } from "@/lib/api/photos-handler";
import { getUploadRuntimeConfig } from "@/lib/api/upload-config";
import { createClient } from "@/lib/supabase/server";

const DETAIL_CACHE_CONTROL = "no-store";

type PhotoTagLink = {
  tags: {
    id: string;
    name: string;
    slug: string;
  } | Array<{
    id: string;
    name: string;
    slug: string;
  }> | null;
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const result = await getPhotoById(id, {
    queryPhotoById: async (photoId) => {
      // Step 1: Get the photo base data
      const { data: photo, error: photoError } = await supabase
        .from("photos")
        .select("*")
        .eq("id", photoId)
        .maybeSingle();
      
      if (photoError) throw photoError;
      if (!photo) return null;

      const [{ data: tagLinks, error: tagError }, { data: collectionLinks, error: collectionError }] = await Promise.all([
        supabase.from("photo_tags").select("tags(id, name, slug)").eq("photo_id", photoId),
        supabase.from("photo_collections").select("categories(id, name, slug)").eq("photo_id", photoId),
      ]);

      if (!tagError && tagLinks) {
        const normalizedTagLinks = tagLinks as PhotoTagLink[];
        (photo as Record<string, unknown>).tags = normalizedTagLinks
          .flatMap((link) => {
            if (!link.tags) return [];
            return Array.isArray(link.tags) ? link.tags : [link.tags];
          })
          .filter((tag) => Boolean(tag?.id));
      } else {
        (photo as Record<string, unknown>).tags = [];
      }

      if (!collectionError && collectionLinks) {
        const normalizedCollectionLinks = collectionLinks as Array<{
          categories:
            | {
                id: string;
                name: string;
                slug: string;
              }
            | Array<{ id: string; name: string; slug: string }>
            | null;
        }>;

        (photo as Record<string, unknown>).collections = normalizedCollectionLinks
          .flatMap((link) => {
            if (!link.categories) return [];
            return Array.isArray(link.categories) ? link.categories : [link.categories];
          })
          .filter((category) => Boolean(category?.id));
      } else {
        (photo as Record<string, unknown>).collections = [];
      }

      return photo;
    },
  });

  if ("error" in result) {
    return NextResponse.json(
      { error: result.error },
      {
        status: result.status,
        headers: {
          "Cache-Control": DETAIL_CACHE_CONTROL,
        },
      },
    );
  }

  const payload = await enrichPhotoDetailWithSecureUrl(result.data);
  return NextResponse.json(payload, {
    status: result.status,
    headers: {
      "Cache-Control": DETAIL_CACHE_CONTROL,
      "CDN-Cache-Control": DETAIL_CACHE_CONTROL,
      "Vercel-CDN-Cache-Control": DETAIL_CACHE_CONTROL,
    },
  });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json()) as {
    title?: string;
    description?: string;
    categoryId?: string;
    location?: string;
    isPublished?: boolean;
    tags?: string[];
    collectionIds?: string[];
    addCollectionId?: string;
    exif?: {
      make?: string;
      model?: string;
      lens?: string;
      focalLength?: string;
      aperture?: string;
      shutterSpeed?: string;
      iso?: string | number;
      takenAt?: string;
    };
  };
  const { exif, ...rawPatch } = body;
  const exifPatch = normalizeExifPatch(exif);

  const supabase = await createClient();

  const result = await updatePhoto(id, { ...rawPatch, ...exifPatch }, {
    requireAuth: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user ? { user: { id: user.id } } : null;
    },
    patchPhoto: async (photoId, patch) => {
      let nextCategoryId: string | undefined = patch.categoryId;
      if (patch.collectionIds !== undefined) {
        nextCategoryId = patch.collectionIds[0];
      } else if (patch.addCollectionId) {
        nextCategoryId = patch.addCollectionId;
      }

      const { data, error } = await supabase
        .from("photos")
        .update({
          title: patch.title,
          description: patch.description,
          category_id: nextCategoryId,
          location: patch.location,
          is_published: patch.isPublished,
          make: patch.make,
          model: patch.model,
          lens: patch.lens,
          focal_length: patch.focalLength,
          aperture: patch.aperture,
          shutter_speed: patch.shutterSpeed,
          iso: patch.iso,
          taken_at: patch.takenAt,
        })
        .eq("id", photoId)
        .select(
          "id,title,description,category_id,location,is_published,make,model,lens,focal_length,aperture,shutter_speed,iso,taken_at",
        )
        .maybeSingle();

      if (error) throw error;
      if (!data) return data;

      if (patch.collectionIds !== undefined || patch.addCollectionId || patch.categoryId) {
        if (patch.collectionIds !== undefined) {
          const normalizedCollectionIds = Array.from(
            new Set(
              patch.collectionIds
                .map((item) => item.trim())
                .filter(Boolean),
            ),
          );

          const { error: clearCollectionsError } = await supabase
            .from("photo_collections")
            .delete()
            .eq("photo_id", photoId);

          if (clearCollectionsError) throw clearCollectionsError;

          if (normalizedCollectionIds.length > 0) {
            const { error: insertCollectionsError } = await supabase
              .from("photo_collections")
              .insert(
                normalizedCollectionIds.map((categoryId) => ({
                  photo_id: photoId,
                  category_id: categoryId,
                })),
              );

            if (insertCollectionsError) throw insertCollectionsError;
          }
        } else {
          const categoryIdToAdd = (patch.addCollectionId ?? patch.categoryId ?? "").trim();
          if (categoryIdToAdd) {
            const { error: insertCollectionError } = await supabase
              .from("photo_collections")
              .upsert(
                [
                  {
                    photo_id: photoId,
                    category_id: categoryIdToAdd,
                  },
                ],
                { onConflict: "photo_id,category_id" },
              );

            if (insertCollectionError) throw insertCollectionError;
          }
        }
      }

      if (patch.tags !== undefined) {
        const normalizedTags = Array.from(
          new Set(
            patch.tags
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        );

        const { error: clearError } = await supabase
          .from("photo_tags")
          .delete()
          .eq("photo_id", photoId);

        if (clearError) throw clearError;

        if (normalizedTags.length > 0) {
          const tagUpserts = normalizedTags.map((tagName) => ({
            name: tagName,
            slug: tagName.toLowerCase().replace(/\s+/g, "-"),
          }));

          const { data: tagRows, error: tagError } = await supabase
            .from("tags")
            .upsert(tagUpserts, { onConflict: "slug" })
            .select("id");

          if (tagError) throw tagError;

          if ((tagRows ?? []).length > 0) {
            const { error: insertPivotError } = await supabase.from("photo_tags").insert(
              (tagRows ?? []).map((tag) => ({
                photo_id: photoId,
                tag_id: tag.id,
              })),
            );

            if (insertPivotError) throw insertPivotError;
          }
        }

        const { data: tagLinks, error: queryTagError } = await supabase
          .from("photo_tags")
          .select("tags(id, name, slug)")
          .eq("photo_id", photoId);

        if (!queryTagError && tagLinks) {
          const normalizedTagLinks = tagLinks as PhotoTagLink[];
          (data as Record<string, unknown>).tags = normalizedTagLinks
            .flatMap((link) => {
              if (!link.tags) return [];
              return Array.isArray(link.tags) ? link.tags : [link.tags];
            })
            .filter((tag) => Boolean(tag?.id));
        }
      }

      const { data: collectionLinks, error: collectionQueryError } = await supabase
        .from("photo_collections")
        .select("categories(id, name, slug)")
        .eq("photo_id", photoId);

      if (!collectionQueryError && collectionLinks) {
        const normalizedCollectionLinks = collectionLinks as Array<{
          categories:
            | {
                id: string;
                name: string;
                slug: string;
              }
            | Array<{ id: string; name: string; slug: string }>
            | null;
        }>;

        (data as Record<string, unknown>).collections = normalizedCollectionLinks
          .flatMap((link) => {
            if (!link.categories) return [];
            return Array.isArray(link.categories) ? link.categories : [link.categories];
          })
          .filter((category) => Boolean(category?.id));
      }

      return data;
    },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const config = getUploadRuntimeConfig(process.env);
  const r2 = new S3Client({
    region: "auto",
    endpoint: config.r2Endpoint,
    credentials: {
      accessKeyId: config.r2AccessKeyId,
      secretAccessKey: config.r2SecretAccessKey,
    },
  });

  const result = await deletePhoto(id, {
    requireAuth: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user ? { user: { id: user.id } } : null;
    },
    removePhoto: async (photoId) => {
      const { data: existing, error: existingError } = await supabase
        .from("photos")
        .select("id,r2_key,thumbnail_key")
        .eq("id", photoId)
        .maybeSingle();

      if (existingError) {
        throw existingError;
      }

      if (!existing) {
        return false;
      }

      await Promise.all([
        deleteFromR2(r2, config.r2PrivateBucketName, existing.r2_key),
        deleteFromR2(r2, config.r2PublicBucketName, existing.thumbnail_key),
      ]);

      const { data: removed, error: removeError } = await supabase
        .from("photos")
        .delete()
        .eq("id", photoId)
        .select("id")
        .maybeSingle();

      if (removeError) {
        throw removeError;
      }

      return Boolean(removed);
    },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}

function normalizeExifPatch(
  exif:
    | {
        make?: string;
        model?: string;
        lens?: string;
        focalLength?: string;
        aperture?: string;
        shutterSpeed?: string;
        iso?: string | number;
        takenAt?: string;
      }
    | undefined,
) {
  if (!exif) {
    return {};
  }

  const make = trimOrNull(exif.make, 100);
  const model = trimOrNull(exif.model, 100);
  const lens = trimOrNull(exif.lens, 100);
  const focalLength = trimOrNull(exif.focalLength, 20);
  const aperture = trimOrNull(exif.aperture, 10);
  const shutterSpeed = trimOrNull(exif.shutterSpeed, 20);

  const iso = normalizeIso(exif.iso);

  const takenAtRaw = trimOrNull(exif.takenAt, 64);
  let takenAt: string | null | undefined = takenAtRaw;
  if (takenAtRaw && takenAtRaw !== null) {
    const parsedDate = new Date(takenAtRaw);
    takenAt = Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString();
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

async function enrichPhotoDetailWithSecureUrl(data: unknown): Promise<Record<string, unknown>> {
  const base = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const r2Key = typeof base.r2_key === "string" ? base.r2_key : null;
  if (!r2Key) return base;

  const signed = await createSignedOriginalUrl(r2Key);
  if (signed) {
    return {
      ...base,
      secure_r2_url: signed.url,
      secure_r2_expires_at: signed.expiresAt,
    };
  }

  const publicDomain = process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? process.env.R2_PUBLIC_DOMAIN ?? "";
  const fallbackUrl = publicDomain ? `https://${publicDomain}/${r2Key}` : null;
  return {
    ...base,
    secure_r2_url: fallbackUrl,
    secure_r2_expires_at: null,
  };
}

async function createSignedOriginalUrl(
  r2Key: string,
): Promise<{ url: string; expiresAt: string } | null> {
  try {
    const config = getUploadRuntimeConfig(process.env);
    const r2 = new S3Client({
      region: "auto",
      endpoint: config.r2Endpoint,
      credentials: {
        accessKeyId: config.r2AccessKeyId,
        secretAccessKey: config.r2SecretAccessKey,
      },
    });
    const expiresIn = config.r2SignedUrlTtlSeconds;
    const url = await getSignedUrl(
      r2,
      new GetObjectCommand({
        Bucket: config.r2PrivateBucketName,
        Key: r2Key,
      }),
      { expiresIn },
    );
    return {
      url,
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    };
  } catch (error) {
    console.error("Failed to create signed photo URL:", error);
    return null;
  }
}

function trimOrNull(value: string | undefined, maxLen: number): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function normalizeIso(value: string | number | undefined): number | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

async function deleteFromR2(r2: S3Client, bucket: string, key: string | null | undefined): Promise<void> {
  if (!key) {
    return;
  }

  await r2.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
}
