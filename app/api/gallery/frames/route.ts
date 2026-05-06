import { NextResponse } from "next/server";
import { resolveAggregateSearchPhotoIdsFromSupabase } from "@/lib/gallery/aggregate-search";
import { createClient } from "@/lib/supabase/server";
import type { GalleryFilters } from "@/lib/gallery/filter-query";

type PhotoQueryRow = {
  id: string;
  title: string | null;
  r2_key: string;
  thumbnail_key: string | null;
  blur_data_url: string | null;
  width: number | null;
  height: number | null;
  categories?: { name?: string | null } | null;
  "categories!photos_category_id_fkey"?: { name?: string | null } | null;
};

type GalleryPhoto = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  category_name?: string;
};

const PUBLIC_BROWSER_CACHE = "public, max-age=0, must-revalidate";
const PUBLIC_CDN_CACHE = "public, s-maxage=45, stale-while-revalidate=240";
const THUMBNAIL_VERSION = (process.env.NEXT_PUBLIC_THUMBNAIL_VERSION ?? "").trim();

function parseNumberParam(value: string | null) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseSortParam(value: string | null): GalleryFilters["sort"] {
  if (value === "oldest") return "oldest";
  if (value === "title_asc") return "title_asc";
  if (value === "title_desc") return "title_desc";
  if (value === "newest") return "newest";
  return undefined;
}

function parseFilters(url: URL): GalleryFilters {
  const tags = url.searchParams
    .getAll("tag")
    .map((item) => item.trim())
    .filter(Boolean);
  const q = (url.searchParams.get("q") ?? url.searchParams.get("search") ?? "").trim() || undefined;
  const category = url.searchParams.get("category")?.trim() || undefined;

  return {
    category,
    q,
    tags: Array.from(new Set(tags)),
    focalMin: parseNumberParam(url.searchParams.get("focalMin")),
    focalMax: parseNumberParam(url.searchParams.get("focalMax")),
    apertureMin: parseNumberParam(url.searchParams.get("apertureMin")),
    apertureMax: parseNumberParam(url.searchParams.get("apertureMax")),
    sort: parseSortParam(url.searchParams.get("sort")),
  };
}

function parseLimit(value: string | null) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 24;
  return Math.max(8, Math.min(60, Math.floor(parsed)));
}

function decodeCursor(token: string | null) {
  if (!token) return 0;
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parsed = Number(decoded);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function encodeCursor(offset: number) {
  return Buffer.from(String(offset), "utf8").toString("base64url");
}

function buildThumbnailUrl(publicDomain: string, key: string) {
  const base = `https://${publicDomain}/${key}`;
  if (!THUMBNAIL_VERSION) return base;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}v=${encodeURIComponent(THUMBNAIL_VERSION)}`;
}

async function queryPublishedPhotosPage(filters: GalleryFilters, offset: number, limit: number): Promise<{
  items: GalleryPhoto[];
  nextCursor: string | null;
}> {
  const supabase = await createClient();
  const publicDomain = process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? "";
  if (!publicDomain) {
    return { items: [], nextCursor: null };
  }

  let query = supabase
    .from("photos")
    .select("id,title,r2_key,thumbnail_key,blur_data_url,width,height,categories!photos_category_id_fkey(name)")
    .eq("is_published", true)
    .range(offset, offset + limit);

  if (filters.sort === "oldest") {
    query = query.order("taken_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true });
  } else if (filters.sort === "title_asc") {
    query = query.order("title", { ascending: true, nullsFirst: false });
  } else if (filters.sort === "title_desc") {
    query = query.order("title", { ascending: false, nullsFirst: false });
  } else if (filters.sort === "newest") {
    query = query.order("taken_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  if (filters.q) {
    const candidateIds = await resolveAggregateSearchPhotoIdsFromSupabase(supabase, filters.q, {
      publicOnly: true,
    });

    if (candidateIds && candidateIds.length === 0) {
      return { items: [], nextCursor: null };
    }

    if (candidateIds) {
      query = query.in("id", candidateIds);
    }
  }

  if (filters.category) {
    const { data: category } = await supabase.from("categories").select("id").eq("slug", filters.category).maybeSingle();
    if (category?.id) {
      const { data: links } = await supabase.from("photo_collections").select("photo_id").eq("category_id", category.id);
      const photoIds = Array.from(new Set((links ?? []).map((item) => String(item.photo_id)).filter(Boolean)));
      if (photoIds.length === 0) return { items: [], nextCursor: null };
      query = query.in("id", photoIds);
    }
  }

  if (typeof filters.focalMin === "number") query = query.gte("focal_length_mm", filters.focalMin);
  if (typeof filters.focalMax === "number") query = query.lte("focal_length_mm", filters.focalMax);
  if (typeof filters.apertureMin === "number") query = query.gte("aperture_value", filters.apertureMin);
  if (typeof filters.apertureMax === "number") query = query.lte("aperture_value", filters.apertureMax);

  if (filters.tags.length > 0) {
    const { data: tagRows } = await supabase.from("tags").select("id").in("slug", filters.tags);
    const tagIds = (tagRows ?? []).map((row) => row.id);
    if (tagIds.length === 0) return { items: [], nextCursor: null };

    const { data: photoTagRows } = await supabase.from("photo_tags").select("photo_id,tag_id").in("tag_id", tagIds);
    const tagHitMap = new Map<string, Set<string>>();
    for (const row of photoTagRows ?? []) {
      const photoId = String(row.photo_id ?? "");
      const tagId = String(row.tag_id ?? "");
      if (!photoId || !tagId) continue;
      const bucket = tagHitMap.get(photoId) ?? new Set<string>();
      bucket.add(tagId);
      tagHitMap.set(photoId, bucket);
    }
    const photoIds = Array.from(tagHitMap.entries())
      .filter(([, tagSet]) => tagSet.size >= tagIds.length)
      .map(([photoId]) => photoId);
    if (photoIds.length === 0) return { items: [], nextCursor: null };
    query = query.in("id", photoIds);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  const rows = ((data as PhotoQueryRow[] | null) ?? []).slice(0, limit + 1);
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const items = pageRows.map((photo) => ({
    id: photo.id,
    title: photo.title ?? "Untitled",
    src: buildThumbnailUrl(publicDomain, photo.thumbnail_key || photo.r2_key),
    blurDataURL: photo.blur_data_url ?? undefined,
    width: photo.width ?? 1200,
    height: photo.height ?? 800,
    category_name: photo.categories?.name || photo["categories!photos_category_id_fkey"]?.name || undefined,
  }));

  return {
    items,
    nextCursor: hasMore ? encodeCursor(offset + limit) : null,
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = parseLimit(url.searchParams.get("limit"));
    const offset = decodeCursor(url.searchParams.get("cursor"));
    const filters = parseFilters(url);
    const payload = await queryPublishedPhotosPage(filters, offset, limit);

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": PUBLIC_BROWSER_CACHE,
        "CDN-Cache-Control": PUBLIC_CDN_CACHE,
        "Vercel-CDN-Cache-Control": PUBLIC_CDN_CACHE,
      },
    });
  } catch (error) {
    console.error("Failed to fetch gallery frames cursor page:", error);
    return NextResponse.json({ items: [], nextCursor: null }, { status: 500 });
  }
}
