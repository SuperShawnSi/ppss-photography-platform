import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { handleUpload } from "@/lib/api/upload-handler";
import { getUploadRuntimeConfig } from "@/lib/api/upload-config";

export async function POST(request: Request) {
  try {
    const config = getUploadRuntimeConfig(process.env);
    const formData = await request.formData();

    const title = String(formData.get("title") ?? "");
    const categoryId = String(formData.get("categoryId") ?? "");
    const collectionIdsRaw = String(formData.get("collectionIds") ?? "[]");
    const description = String(formData.get("description") ?? "");
    const location = String(formData.get("location") ?? "");
    const tagsRaw = String(formData.get("tags") ?? "[]");
    const isPublished = String(formData.get("isPublished") ?? "false") === "true";
    const originalImage = formData.get("compressedImage") as File | null;
    const thumbnailImage = formData.get("thumbnail") as File | null;
    const blurDataURL = String(formData.get("blurDataURL") ?? "");
    const width = Number(formData.get("width") ?? "0");
    const height = Number(formData.get("height") ?? "0");
    const aspectRatio = Number(formData.get("aspectRatio") ?? "0");
    const exifRaw = String(formData.get("exif") ?? "");
    const exif = parseExif(exifRaw);

    let tags: string[] = [];
    try {
      tags = JSON.parse(tagsRaw);
    } catch {
      tags = [];
    }
    let collectionIds: string[] = [];
    try {
      const parsed = JSON.parse(collectionIdsRaw);
      collectionIds = Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
    } catch {
      collectionIds = [];
    }

    const normalizedCollectionIds = Array.from(new Set(collectionIds.map((item) => item.trim()).filter(Boolean)));
    const primaryCategoryId = normalizedCollectionIds[0] ?? categoryId;

    const cookieStore = await cookies();
    const supabase = createServerClient(
      config.supabaseUrl,
      config.supabaseAnonKey,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      },
    );

    const r2 = new S3Client({
      region: "auto",
      endpoint: config.r2Endpoint,
      credentials: {
        accessKeyId: config.r2AccessKeyId,
        secretAccessKey: config.r2SecretAccessKey,
      },
    });

    const result = await handleUpload(
      {
        title,
        categoryId: primaryCategoryId,
        collectionIds: normalizedCollectionIds,
        location: location || undefined,
        description: description || undefined,
        tags,
        isPublished,
        originalImage: originalImage as File,
        thumbnailImage: thumbnailImage as File,
        blurDataURL,
        width,
        height,
        aspectRatio,
        exif,
        photoDir: config.r2PhotoDir,
        thumbnailDir: config.r2ThumbnailDir,
      },
      {
        requireAuth: async () => {
          const {
            data: { user },
          } = await supabase.auth.getUser();

          return user ? { user: { id: user.id } } : null;
        },
        uploadImage: async (input) => {
          await r2.send(
            new PutObjectCommand({
              Bucket: config.r2PrivateBucketName,
              Key: input.key,
              Body: input.body,
              ContentType: input.contentType,
              CacheControl: config.r2CacheControl,
            }),
          );
          return { key: input.key };
        },
        uploadThumbnail: async (input) => {
          await r2.send(
            new PutObjectCommand({
              Bucket: config.r2PublicBucketName,
              Key: input.key,
              Body: input.body,
              ContentType: input.contentType,
              CacheControl: config.r2CacheControl,
            }),
          );
          return { key: input.key };
        },
        insertPhoto: async (input) => {
          const { data, error } = await supabase
            .from("photos")
            .insert({
              title: input.title,
              category_id: input.categoryId,
              location: input.location ?? null,
              description: input.description ?? null,
              is_published: input.isPublished,
              r2_key: input.r2Key,
              thumbnail_key: input.thumbnailKey,
              blur_data_url: input.blurDataURL,
              width: input.width,
              height: input.height,
              aspect_ratio: input.aspectRatio,
              make: input.make ?? null,
              model: input.model ?? null,
              lens: input.lens ?? null,
              focal_length: input.focalLength ?? null,
              aperture: input.aperture ?? null,
              shutter_speed: input.shutterSpeed ?? null,
              iso: input.iso ?? null,
              taken_at: input.takenAt ?? null,
            })
            .select("id")
            .single();

          if (error || !data) {
            throw new Error(mapUploadDbError(error));
          }

          const photoId = data.id as string;

          const nextCollectionIds = Array.from(
            new Set([...(input.collectionIds ?? []), ...(input.categoryId ? [input.categoryId] : [])]),
          );

          if (nextCollectionIds.length > 0) {
            await supabase.from("photo_collections").upsert(
              nextCollectionIds.map((nextCategoryId) => ({
                photo_id: photoId,
                category_id: nextCategoryId,
              })),
              { onConflict: "photo_id,category_id" },
            );
          }

          // Handle Tags
          if (input.tags && input.tags.length > 0) {
            const tagUpserts = input.tags.map(tagName => ({
              name: tagName,
              slug: tagName.toLowerCase().replace(/\s+/g, '-')
            }));

            // Upsert tags and get their IDs
            const { data: tagData, error: tagError } = await supabase
              .from("tags")
              .upsert(tagUpserts, { onConflict: 'slug' })
              .select("id");

            if (!tagError && tagData) {
              const photoTags = tagData.map(t => ({
                photo_id: photoId,
                tag_id: t.id
              }));

              await supabase.from("photo_tags").insert(photoTags);
            }
          }

          return { id: photoId };
        },
      },
    );

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data, { status: result.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UPLOAD_SERVER_ERROR";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function mapUploadDbError(error: { code?: string; message?: string } | null): string {
  if (!error) {
    return "UPLOAD_DB_INSERT_FAILED";
  }

  if (error.code === "42703" && (error.message ?? "").includes("aspect_ratio")) {
    return "UPLOAD_DB_MISSING_ASPECT_RATIO_MIGRATION";
  }

  if (error.code === "23503") {
    return "UPLOAD_INVALID_CATEGORY_ID";
  }

  if (error.code === "42501") {
    return "UPLOAD_DB_PERMISSION_DENIED";
  }

  return "UPLOAD_DB_INSERT_FAILED";
}

function parseExif(
  raw: string,
):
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
  | undefined {
  if (!raw) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : undefined;
  } catch {
    return undefined;
  }
}
