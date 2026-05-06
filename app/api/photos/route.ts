import { NextResponse } from "next/server";
import { listPhotos } from "@/lib/api/photos-handler";
import { resolveAggregateSearchPhotoIdsFromSupabase } from "@/lib/gallery/aggregate-search";
import { createClient } from "@/lib/supabase/server";

const LIST_PUBLIC_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";
const LIST_PRIVATE_CACHE_CONTROL = "no-store";
const LIST_PUBLIC_BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate";

function parsePositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value ?? "");
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNumberParam(value: string | null) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseSortParam(value: string | null): "newest" | "oldest" | "title_asc" | "title_desc" {
  if (value === "oldest") return "oldest";
  if (value === "title_asc") return "title_asc";
  if (value === "title_desc") return "title_desc";
  return "newest";
}

function parseTags(url: URL) {
  const tags = url.searchParams
    .getAll("tag")
    .map((tag) => tag.trim())
    .filter(Boolean);

  return tags.length > 0 ? Array.from(new Set(tags)) : undefined;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = parsePositiveInt(url.searchParams.get("page"), 1);
  const pageSize = parsePositiveInt(url.searchParams.get("pageSize"), 20);
  const search = url.searchParams.get("q") ?? url.searchParams.get("search") ?? undefined;
  const categorySlug = url.searchParams.get("category") ?? undefined;
  const publicOnly = url.searchParams.get("publicOnly") !== "false";
  const tags = parseTags(url);
  const focalMin = parseNumberParam(url.searchParams.get("focalMin"));
  const focalMax = parseNumberParam(url.searchParams.get("focalMax"));
  const apertureMin = parseNumberParam(url.searchParams.get("apertureMin"));
  const apertureMax = parseNumberParam(url.searchParams.get("apertureMax"));
  const sort = parseSortParam(url.searchParams.get("sort"));

  const supabase = await createClient();

  const result = await listPhotos(
    {
      page,
      pageSize,
      search,
      categorySlug,
      publicOnly,
      tags,
      focalMin,
      focalMax,
      apertureMin,
      apertureMax,
      sort,
    },
    {
      queryPhotos: async ({
        page,
        pageSize,
        search,
        categorySlug,
        publicOnly,
        tags,
        focalMin,
        focalMax,
        apertureMin,
        apertureMax,
        sort,
      }) => {
        let query = supabase
          .from("photos")
          .select(
            "id,title,description,category_id,is_published,thumbnail_key,r2_key,created_at,focal_length_mm,aperture_value",
          )
          .range((page - 1) * pageSize, page * pageSize - 1);

        if (sort === "oldest") {
          query = query
            .order("taken_at", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: true });
        } else if (sort === "title_asc") {
          query = query.order("title", { ascending: true, nullsFirst: false });
        } else if (sort === "title_desc") {
          query = query.order("title", { ascending: false, nullsFirst: false });
        } else {
          query = query
            .order("taken_at", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false });
        }

        if (publicOnly) {
          query = query.eq("is_published", true);
        }

        if (search) {
          const candidateIds = await resolveAggregateSearchPhotoIdsFromSupabase(supabase, search, {
            publicOnly,
          });

          if (candidateIds && candidateIds.length === 0) {
            return [];
          }

          if (candidateIds) {
            query = query.in("id", candidateIds);
          }
        }

        if (categorySlug) {
          const { data: category } = await supabase
            .from("categories")
            .select("id")
            .eq("slug", categorySlug)
            .maybeSingle();

          if (category?.id) {
            query = query.eq("category_id", category.id);
          }
        }

        if (typeof focalMin === "number") {
          query = query.gte("focal_length_mm", focalMin);
        }

        if (typeof focalMax === "number") {
          query = query.lte("focal_length_mm", focalMax);
        }

        if (typeof apertureMin === "number") {
          query = query.gte("aperture_value", apertureMin);
        }

        if (typeof apertureMax === "number") {
          query = query.lte("aperture_value", apertureMax);
        }

        if (tags && tags.length > 0) {
          const { data: tagRows, error: tagError } = await supabase.from("tags").select("id").in("slug", tags);
          if (tagError) throw tagError;

          const tagIds = (tagRows ?? [])
            .map((row) => String((row as { id?: string }).id ?? ""))
            .filter(Boolean);

          if (tagIds.length === 0) {
            return [];
          }

          const { data: pivotRows, error: pivotError } = await supabase
            .from("photo_tags")
            .select("photo_id")
            .in("tag_id", tagIds);

          if (pivotError) throw pivotError;

          const photoIds = Array.from(
            new Set(
              (pivotRows ?? [])
                .map((row) => String((row as { photo_id?: string }).photo_id ?? ""))
                .filter(Boolean),
            ),
          );

          if (photoIds.length === 0) {
            return [];
          }

          query = query.in("id", photoIds);
        }

        const { data, error } = await query;
        if (error) throw error;
        return data ?? [];
      },
    },
  );

  const cacheControl = publicOnly ? LIST_PUBLIC_BROWSER_CACHE_CONTROL : LIST_PRIVATE_CACHE_CONTROL;
  const cdnCacheControl = publicOnly ? LIST_PUBLIC_CACHE_CONTROL : LIST_PRIVATE_CACHE_CONTROL;
  return NextResponse.json(result.data, {
    status: result.status,
    headers: {
      "Cache-Control": cacheControl,
      "CDN-Cache-Control": cdnCacheControl,
      "Vercel-CDN-Cache-Control": cdnCacheControl,
    },
  });
}
