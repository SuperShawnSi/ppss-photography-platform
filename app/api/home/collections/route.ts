import { NextResponse } from "next/server";
import { getHomeCollectionsCursorPage } from "@/lib/gallery/home-collections";

const PUBLIC_BROWSER_CACHE = "public, max-age=0, must-revalidate";
const PUBLIC_CDN_CACHE = "public, s-maxage=45, stale-while-revalidate=240";

function parseLimit(raw: string | null) {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 6;
  return Math.max(3, Math.min(10, Math.floor(parsed)));
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const excludeSlug = (url.searchParams.get("excludeSlug") ?? "").trim() || undefined;
    const limit = parseLimit(url.searchParams.get("limit"));
    const payload = await getHomeCollectionsCursorPage({ cursor, limit, excludeSlug });

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": PUBLIC_BROWSER_CACHE,
        "CDN-Cache-Control": PUBLIC_CDN_CACHE,
        "Vercel-CDN-Cache-Control": PUBLIC_CDN_CACHE,
      },
    });
  } catch (error) {
    console.error("Failed to fetch home collections cursor page:", error);
    return NextResponse.json({ items: [], nextCursor: null }, { status: 500 });
  }
}
