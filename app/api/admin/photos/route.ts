import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_SESSION_COOKIE, isAdminSessionFresh } from "@/lib/admin-session";
import { buildPublicThumbnailUrl } from "@/lib/r2/thumbnail-url";

function parsePositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value ?? "");
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = parsePositiveInt(url.searchParams.get("page"), 1);
  const pageSize = Math.min(parsePositiveInt(url.searchParams.get("pageSize"), 24), 100);
  const rawQuery = (url.searchParams.get("q") ?? "").trim();
  const safeQuery = rawQuery.replace(/[,%_()]/g, "").trim();
  const query = safeQuery.length > 0 ? safeQuery : undefined;
  const excludeCollectionId = (url.searchParams.get("excludeCollectionId") ?? "").trim() || undefined;

  const cookieStore = await cookies();
  const adminSessionRaw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!isAdminSessionFresh(adminSessionRaw)) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let candidateIds: string[] | null = null;
  if (query) {
    const { data: textMatchedRows, error: textError } = await supabase
      .from("photos")
      .select("id")
      .or(
        [
          `title.ilike.%${query}%`,
          `description.ilike.%${query}%`,
          `location.ilike.%${query}%`,
          `make.ilike.%${query}%`,
          `model.ilike.%${query}%`,
          `lens.ilike.%${query}%`,
          `focal_length.ilike.%${query}%`,
          `aperture.ilike.%${query}%`,
          `shutter_speed.ilike.%${query}%`,
        ].join(","),
      );

    if (textError) {
      return NextResponse.json({ error: "PHOTO_SEARCH_FAILED" }, { status: 500 });
    }

    const { data: tagRows, error: tagError } = await supabase
      .from("tags")
      .select("id")
      .or(`name.ilike.%${query}%,slug.ilike.%${query}%`);

    if (tagError) {
      return NextResponse.json({ error: "PHOTO_SEARCH_FAILED" }, { status: 500 });
    }

    let tagMatchedPhotoIds: string[] = [];
    if ((tagRows ?? []).length > 0) {
      const tagIds = (tagRows ?? []).map((row) => row.id);
      const { data: pivotRows, error: pivotError } = await supabase
        .from("photo_tags")
        .select("photo_id")
        .in("tag_id", tagIds);

      if (pivotError) {
        return NextResponse.json({ error: "PHOTO_SEARCH_FAILED" }, { status: 500 });
      }

      tagMatchedPhotoIds = Array.from(
        new Set((pivotRows ?? []).map((row) => String(row.photo_id)).filter(Boolean)),
      );
    }

    candidateIds = Array.from(
      new Set([
        ...(textMatchedRows ?? []).map((row) => String(row.id)).filter(Boolean),
        ...tagMatchedPhotoIds,
      ]),
    );

    if (candidateIds.length === 0) {
      return NextResponse.json({ items: [], page, pageSize, total: 0 }, { status: 200 });
    }
  }

  let idQuery = supabase.from("photos").select("id,created_at").order("created_at", { ascending: false });
  if (candidateIds) {
    idQuery = idQuery.in("id", candidateIds);
  }

  const { data: orderedRows, error: orderedError } = await idQuery;
  if (orderedError) {
    return NextResponse.json({ error: "PHOTO_QUERY_FAILED" }, { status: 500 });
  }

  let orderedIds = (orderedRows ?? []).map((row) => String(row.id)).filter(Boolean);

  if (excludeCollectionId) {
    const { data: linkedRows, error: linkedError } = await supabase
      .from("photo_collections")
      .select("photo_id")
      .eq("category_id", excludeCollectionId);

    if (!linkedError) {
      const excludedIds = new Set((linkedRows ?? []).map((row) => String(row.photo_id)).filter(Boolean));
      orderedIds = orderedIds.filter((id) => !excludedIds.has(id));
    }
  }

  const total = orderedIds.length;
  const start = (page - 1) * pageSize;
  const pageIds = orderedIds.slice(start, start + pageSize);

  if (pageIds.length === 0) {
    return NextResponse.json({ items: [], page, pageSize, total }, { status: 200 });
  }

  const { data: photoRows, error: photoError } = await supabase
    .from("photos")
    .select(
      "id,title,description,location,category_id,is_published,r2_key,thumbnail_key,make,model,lens,focal_length,aperture,shutter_speed,iso,taken_at",
    )
    .in("id", pageIds);

  if (photoError) {
    return NextResponse.json({ error: "PHOTO_QUERY_FAILED" }, { status: 500 });
  }

  const { data: tagLinks } = await supabase
    .from("photo_tags")
    .select("photo_id,tags(id,name,slug)")
    .in("photo_id", pageIds);

  const tagsByPhotoId = new Map<string, Array<{ id: string; name: string; slug: string }>>();
  for (const link of (tagLinks ?? []) as Array<{
    photo_id: string;
    tags:
      | {
          id: string;
          name: string;
          slug: string;
        }
      | Array<{ id: string; name: string; slug: string }>
      | null;
  }>) {
    const existing = tagsByPhotoId.get(link.photo_id) ?? [];
    if (!link.tags) {
      tagsByPhotoId.set(link.photo_id, existing);
      continue;
    }
    const next = Array.isArray(link.tags) ? link.tags : [link.tags];
    tagsByPhotoId.set(link.photo_id, [...existing, ...next]);
  }

  const { data: collectionLinks } = await supabase
    .from("photo_collections")
    .select("photo_id,categories(id,name,slug)")
    .in("photo_id", pageIds);

  const collectionsByPhotoId = new Map<string, Array<{ id: string; name: string; slug: string }>>();
  for (const link of (collectionLinks ?? []) as Array<{
    photo_id: string;
    categories:
      | {
          id: string;
          name: string;
          slug: string;
        }
      | Array<{ id: string; name: string; slug: string }>
      | null;
  }>) {
    const existing = collectionsByPhotoId.get(link.photo_id) ?? [];
    if (!link.categories) {
      collectionsByPhotoId.set(link.photo_id, existing);
      continue;
    }
    const next = Array.isArray(link.categories) ? link.categories : [link.categories];
    collectionsByPhotoId.set(link.photo_id, [...existing, ...next]);
  }

  const rowsById = new Map((photoRows ?? []).map((row) => [String(row.id), row]));

  const items = pageIds.flatMap((photoId) => {
    const row = rowsById.get(photoId);
    if (!row) {
      return [];
    }

    const previewKey = row.thumbnail_key || row.r2_key;
    const thumbnailUrl = buildPublicThumbnailUrl(previewKey);

    return [
      {
        id: row.id,
        title: row.title ?? "Untitled",
        description: row.description ?? "",
        location: row.location ?? "",
        category_id: row.category_id ?? "",
        is_published: Boolean(row.is_published),
        thumbnail_url: thumbnailUrl,
        tags: tagsByPhotoId.get(row.id) ?? [],
        collections: collectionsByPhotoId.get(row.id) ?? [],
        make: row.make ?? "",
        model: row.model ?? "",
        lens: row.lens ?? "",
        focal_length: row.focal_length ?? "",
        aperture: row.aperture ?? "",
        shutter_speed: row.shutter_speed ?? "",
        iso: row.iso ?? null,
        taken_at: row.taken_at ?? "",
      },
    ];
  });

  return NextResponse.json({ items, page, pageSize, total }, { status: 200 });
}
