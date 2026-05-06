import { GetObjectCommand } from "@aws-sdk/client-s3";
import { createR2Client } from "@/lib/r2/client";
import { recordSiteEventServer } from "@/lib/site-events/server";

export const runtime = "nodejs";

const ABOUT_IMAGE_FALLBACK_KEY = "about/about_img.webp";
const ABOUT_IMAGE_CACHE_CONTROL = "public, max-age=3600, stale-while-revalidate=86400";

function resolvePrivateBucket() {
  return (process.env.R2_PRIVATE_BUCKET_NAME ?? "").trim();
}

function resolveAboutImageKey() {
  const raw = (process.env.NEXT_PUBLIC_ABOUT_IMAGE_KEY ?? ABOUT_IMAGE_FALLBACK_KEY).trim();
  return raw.replace(/^\/+/, "") || ABOUT_IMAGE_FALLBACK_KEY;
}

export async function GET() {
  const bucket = resolvePrivateBucket();
  if (!bucket) {
    return new Response("R2_PRIVATE_BUCKET_NAME is not configured.", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const key = resolveAboutImageKey();

  try {
    const client = createR2Client();
    const object = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    if (!object.Body) {
      return new Response("About image body is empty.", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const stream = object.Body.transformToWebStream();
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": object.ContentType ?? "image/webp",
        "Cache-Control": ABOUT_IMAGE_CACHE_CONTROL,
      },
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "Code" in error
        ? String((error as { Code?: unknown }).Code ?? "")
        : "";

    if (code === "NoSuchKey") {
      await recordSiteEventServer({
        event_type: "r2_miss",
        path: "/api/about-image",
        metadata: {
          bucket,
          key,
          code,
        },
      });
    } else {
      await recordSiteEventServer({
        event_type: "api_error",
        path: "/api/about-image",
        metadata: {
          bucket,
          key,
          code: code || "unknown_error",
        },
      });
    }

    console.error("Failed to load about image from private bucket:", {
      bucket,
      key,
      error,
    });
    return new Response("About image not found.", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
