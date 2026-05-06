import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { HomeFeedShowcase } from "@/components/gallery/HomeFeedShowcase";
import { FilteredMasonryGallery } from "@/components/gallery/FilteredMasonryGallery";
import { HomeCollectionsRotator } from "@/components/gallery/HomeCollectionsRotator";
import { HomeScrollRestorer } from "@/components/gallery/HomeScrollRestorer";
import { HomeEntryLoadingGate } from "@/components/gallery/HomeEntryLoadingGate";
import { ActiveFilterBar } from "@/components/gallery/ActiveFilterBar";
import { HomeFooterActions } from "@/components/layout/HomeFooterActions";
import { LoadingPill } from "@/components/shared/LoadingPill";
import { resolveAggregateSearchPhotoIdsFromSupabase } from "@/lib/gallery/aggregate-search";
import { buildHomeFeedBatch, type HomeFeedCandidate } from "@/lib/gallery/home-feed";
import { buildHomeSummaryLabel } from "@/lib/gallery/home-summary";
import { buildFilterHref, parseFilterSearchParams, type GalleryFilters } from "@/lib/gallery/filter-query";
import { getHomeCollectionsCursorPage } from "@/lib/gallery/home-collections";
import { createClient } from "@/lib/supabase/server";

type GalleryPhoto = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  category_name?: string;
};

type SearchParams = Record<string, string | string[] | undefined>;
type HomePageProps = { searchParams: Promise<SearchParams> };
type ResultEntrySource = "home" | "categories" | undefined;
type PhotoQueryRow = {
  id: string;
  title: string | null;
  r2_key: string;
  thumbnail_key: string | null;
  category_id?: string | null;
  blur_data_url: string | null;
  width: number | null;
  height: number | null;
  categories?: { name?: string | null } | null;
  "categories!photos_category_id_fkey"?: { name?: string | null } | null;
};
type HomePhotoQueryRow = PhotoQueryRow & {
  photo_collections?: Array<{ category_id?: string | null }> | null;
};

const THUMBNAIL_VERSION = (process.env.NEXT_PUBLIC_THUMBNAIL_VERSION ?? "").trim();
const FILTER_INITIAL_PAGE_SIZE = 24;
const HOME_LANDING_PAGE_SIZE = 24;
const HOME_LANDING_CANDIDATE_LIMIT = 180;
const HOME_COLLECTION_PREVIEW_LIMIT = 6;

function buildThumbnailUrl(publicDomain: string, key: string) {
  const base = `https://${publicDomain}/${key}`;
  if (!THUMBNAIL_VERSION) return base;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}v=${encodeURIComponent(THUMBNAIL_VERSION)}`;
}

function encodeCursor(offset: number) {
  return Buffer.from(String(offset), "utf8").toString("base64url");
}

function decodeCursor(token?: string | null) {
  if (!token) return 0;
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parsed = Number(decoded);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

async function getCategoryNameBySlug(slug?: string): Promise<string | undefined> {
  if (!slug) return undefined;

  try {
    const supabase = await createClient();
    const { data } = await supabase.from("categories").select("name").eq("slug", slug).maybeSingle();
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    return name || undefined;
  } catch {
    return undefined;
  }
}

async function getPublishedPhotosCursorPage(
  filters: GalleryFilters,
  cursor?: string | null,
  limit = FILTER_INITIAL_PAGE_SIZE,
): Promise<{ items: GalleryPhoto[]; nextCursor: string | null }> {
  try {
    const supabase = await createClient();
    const offset = decodeCursor(cursor);
    let query = supabase
      .from("photos")
      .select("id,title,r2_key,thumbnail_key,blur_data_url,width,height,categories!photos_category_id_fkey(name)")
      .eq("is_published", true)
      .range(offset, offset + limit);

    if (filters.sort === "oldest") {
      query = query
        .order("taken_at", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true });
    } else if (filters.sort === "title_asc") {
      query = query.order("title", { ascending: true, nullsFirst: false });
    } else if (filters.sort === "title_desc") {
      query = query.order("title", { ascending: false, nullsFirst: false });
    } else if (filters.sort === "newest") {
      query = query
        .order("taken_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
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
      const { data: category } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", filters.category)
        .maybeSingle();
      if (category?.id) {
        const { data: links } = await supabase.from("photo_collections").select("photo_id").eq("category_id", category.id);
        const photoIds = Array.from(new Set((links ?? []).map((item) => String(item.photo_id)).filter(Boolean)));
        if (photoIds.length === 0) {
          return { items: [], nextCursor: null };
        }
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
      if (tagIds.length === 0) {
        return { items: [], nextCursor: null };
      }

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
      if (photoIds.length === 0) {
        return { items: [], nextCursor: null };
      }
      query = query.in("id", photoIds);
    }

    const { data, error } = await query;
    if (error) throw error;
    const rows = ((data as PhotoQueryRow[] | null) ?? []).slice(0, limit + 1);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map((photo) => ({
      id: photo.id,
      title: photo.title ?? "Untitled",
      src: buildThumbnailUrl(process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? "", photo.thumbnail_key || photo.r2_key),
      blurDataURL: photo.blur_data_url ?? undefined,
      width: photo.width ?? 1200,
      height: photo.height ?? 800,
      category_name: photo.categories?.name || photo["categories!photos_category_id_fkey"]?.name || undefined,
    }));

    return { items, nextCursor: hasMore ? encodeCursor(offset + limit) : null };
  } catch (err) {
    console.error("Error fetching cursor photos:", err);
    return { items: [], nextCursor: null };
  }
}

async function getGlobalSiteStats(): Promise<{
  publishedPhotoCount: number | null;
  totalCollections: number | null;
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_stats")
      .select("published_photo_count,total_collection_count")
      .eq("key", "global")
      .maybeSingle<{ published_photo_count: number | null; total_collection_count: number | null }>();

    if (error) throw error;

    const publishedPhotoCount = Number(data?.published_photo_count ?? NaN);
    const totalCollections = Number(data?.total_collection_count ?? NaN);

    return {
      publishedPhotoCount: Number.isFinite(publishedPhotoCount) && publishedPhotoCount >= 0 ? publishedPhotoCount : null,
      totalCollections: Number.isFinite(totalCollections) && totalCollections >= 0 ? totalCollections : null,
    };
  } catch {
    return {
      publishedPhotoCount: null,
      totalCollections: null,
    };
  }
}

async function getHomeFeedCandidates(limit = HOME_LANDING_CANDIDATE_LIMIT): Promise<HomeFeedCandidate[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("photos")
      .select(
        "id,title,r2_key,thumbnail_key,blur_data_url,width,height,category_id,categories!photos_category_id_fkey(name),photo_collections(category_id)",
      )
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .range(0, Math.max(0, limit - 1));

    if (error) {
      throw error;
    }

    return ((data as HomePhotoQueryRow[] | null) ?? []).map((photo) => ({
      id: photo.id,
      title: photo.title ?? "Untitled",
      src: buildThumbnailUrl(process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? "", photo.thumbnail_key || photo.r2_key),
      blurDataURL: photo.blur_data_url ?? undefined,
      width: photo.width ?? 1200,
      height: photo.height ?? 800,
      category_name: photo.categories?.name || photo["categories!photos_category_id_fkey"]?.name || undefined,
      primaryCollectionId: typeof photo.category_id === "string" ? photo.category_id : null,
      collectionIds: Array.from(
        new Set(
          (photo.photo_collections ?? [])
            .map((item) => item?.category_id?.trim() ?? "")
            .filter(Boolean),
        ),
      ),
    }));
  } catch (error) {
    console.error("Error fetching home feed candidates:", error);
    return [];
  }
}

function hasActiveFilters(filters: GalleryFilters): boolean {
  return Boolean(
    filters.category ||
      filters.q ||
      filters.tags.length > 0 ||
      typeof filters.focalMin === "number" ||
      typeof filters.focalMax === "number" ||
      typeof filters.apertureMin === "number" ||
      typeof filters.apertureMax === "number" ||
      filters.sort,
  );
}

function getFilterStateKey(filters: GalleryFilters): string {
  return [
    filters.category ?? "",
    filters.q ?? "",
    filters.tags.join(","),
    filters.sort ?? "",
    filters.focalMin ?? "",
    filters.focalMax ?? "",
    filters.apertureMin ?? "",
    filters.apertureMax ?? "",
  ].join("|");
}

export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  const rawSearchParams = await searchParams;
  const filters = parseFilterSearchParams(rawSearchParams);
  const rawView = Array.isArray(rawSearchParams.view) ? rawSearchParams.view[0] : rawSearchParams.view;
  const rawSort = Array.isArray(rawSearchParams.sort) ? rawSearchParams.sort[0] : rawSearchParams.sort;
  const forceFilteredResults = rawView === "results" || Boolean(rawSort);
  const hasActive = hasActiveFilters(filters);
  const hasFilters = hasActive || forceFilteredResults;

  if (!hasFilters) {
    return { title: "PP@SS" };
  }

  if (rawView === "results" && !hasActive) {
    return { title: { absolute: "All Photos · PP@SS" } };
  }

  if (filters.category) {
    const categoryName = await getCategoryNameBySlug(filters.category);
    return { title: { absolute: categoryName ? `${categoryName} · PP@SS` : "Results · PP@SS" } };
  }

  return { title: { absolute: "Results · PP@SS" } };
}

function FilteredMasonryLoading() {
  return (
    <div className="relative mb-8 min-h-[44vh] animate-fade-in-soft overflow-hidden rounded-2xl border border-border/40 bg-background/60">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(148,163,184,0.16),transparent_48%),radial-gradient(circle_at_75%_78%,rgba(148,163,184,0.14),transparent_45%)]" />
      <div className="relative z-10 flex h-full min-h-[44vh] flex-col items-center justify-center gap-4">
        <LoadingPill label="Developing filtered frames..." />
      </div>
    </div>
  );
}

function FilteredResultsLoading({
  filters,
  entrySource,
}: {
  filters: GalleryFilters;
  entrySource?: ResultEntrySource;
}) {
  return (
    <>
      <ActiveFilterBar
        key={`bar-${getFilterStateKey(filters)}`}
        filters={filters}
        summaryText="Loading frames..."
        entrySource={entrySource}
      />
      <div className="mb-16 max-w-2xl animate-fade-up">
        <p className="text-lg md:text-xl text-text-soft italic font-light leading-relaxed">
          Capturing the quiet cinematic moments in everyday life.
          A focal-length-spanning study of light, shadow, and the human condition.
        </p>
      </div>
      <FilteredMasonryLoading />
    </>
  );
}

async function FilteredResultsContent({
  filters,
  entrySource,
}: {
  filters: GalleryFilters;
  entrySource?: ResultEntrySource;
}) {
  const [{ items: photos, nextCursor }, categoryDisplayName] = await Promise.all([
    getPublishedPhotosCursorPage(filters, null, FILTER_INITIAL_PAGE_SIZE),
    getCategoryNameBySlug(filters.category),
  ]);

  const summaryText = !hasActiveFilters(filters)
    ? "All published frames"
    : photos.length === 0
      ? "No frames matched"
      : "Filtered results";

  return (
    <>
      <ActiveFilterBar
        key={`bar-${getFilterStateKey(filters)}`}
        filters={filters}
        categoryDisplayName={categoryDisplayName}
        entrySource={entrySource}
        summaryText={summaryText}
      />

      <div className="mb-16 max-w-2xl animate-fade-up">
        <p className="text-lg md:text-xl text-text-soft italic font-light leading-relaxed">
          Capturing the quiet cinematic moments in everyday life.
          A focal-length-spanning study of light, shadow, and the human condition.
        </p>
      </div>

      {photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 animate-fade-up">
          <span className="material-symbols-outlined text-4xl text-text-soft mb-4">sentiment_dissatisfied</span>
          <p className="text-xl font-light italic text-text-soft">No frames found in this collection.</p>
          <Link href="/" className="mt-6 text-sm underline decoration-primary/30 underline-offset-4 hover:text-primary transition-colors">
            Reset Archive
          </Link>
        </div>
      ) : (
        <FilteredMasonryGallery photos={photos} initialNextCursor={nextCursor} />
      )}
    </>
  );
}

function HomeLandingLoading() {
  return (
    <div className="flex min-h-[42vh] flex-col items-center justify-center gap-4 animate-fade-up">
      <LoadingPill label="Loading gallery frames..." />
    </div>
  );
}

async function HomeLandingContent({ filters }: { filters: GalleryFilters }) {
  const [candidates, siteStats] = await Promise.all([
    getHomeFeedCandidates(),
    getGlobalSiteStats(),
  ]);

  const initialBatch = buildHomeFeedBatch(candidates, {
    heroCount: 5,
    galleryCount: HOME_LANDING_PAGE_SIZE,
  });
  const summaryLabel = buildHomeSummaryLabel({
    publishedPhotoCount: siteStats.publishedPhotoCount,
    totalCollections: siteStats.totalCollections,
    candidateCount: candidates.length,
    landingPageSize: HOME_LANDING_PAGE_SIZE,
  });

  return (
    <>
      {initialBatch.usedIds.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 animate-fade-up">
          <span className="material-symbols-outlined text-4xl text-text-soft mb-4">sentiment_dissatisfied</span>
          <p className="text-xl font-light italic text-text-soft">No frames found in this collection.</p>
          <Link href="/" className="mt-6 text-sm underline decoration-primary/30 underline-offset-4 hover:text-primary transition-colors">
            Reset Archive
          </Link>
        </div>
      ) : (
        <HomeFeedShowcase candidates={candidates} summaryLabel={summaryLabel} />
      )}

      <Suspense fallback={null}>
        <HomeCollectionsSection filters={filters} />
      </Suspense>

      <div className="mt-40 flex justify-center scroll-fade-up">
        <Link
          href={buildFilterHref(filters, {}, "/categories")}
          className="inline-flex items-center gap-4 px-12 py-5 border border-border rounded-full hover:bg-foreground hover:text-background transition-all duration-500 group"
        >
          <span className="text-xs font-bold tracking-[0.3em] uppercase">Enter Digital Archive</span>
          <span className="material-symbols-outlined text-sm transition-transform group-hover:translate-x-1">arrow_forward</span>
        </Link>
      </div>
    </>
  );
}

async function HomeCollectionsSection({ filters }: { filters: GalleryFilters }) {
  const { items, nextCursor } = await getHomeCollectionsCursorPage({
    limit: HOME_COLLECTION_PREVIEW_LIMIT,
    excludeSlug: filters.category,
  });
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-32 scroll-fade-up">
      <h2 className="mb-16 text-[10px] font-bold tracking-[0.5em] uppercase text-text-soft text-center opacity-80">Continues in Archive</h2>
      <HomeCollectionsRotator
        initialItems={items}
        initialNextCursor={nextCursor}
        activeCategorySlug={filters.category}
      />
    </div>
  );
}

export default async function Home({ searchParams }: HomePageProps) {
  const rawSearchParams = await searchParams;
  const filters = parseFilterSearchParams(rawSearchParams);
  const rawView = Array.isArray(rawSearchParams.view) ? rawSearchParams.view[0] : rawSearchParams.view;
  const rawSort = Array.isArray(rawSearchParams.sort) ? rawSearchParams.sort[0] : rawSearchParams.sort;
  const rawEntry = Array.isArray(rawSearchParams.entry) ? rawSearchParams.entry[0] : rawSearchParams.entry;
  const rawFrom = Array.isArray(rawSearchParams.from) ? rawSearchParams.from[0] : rawSearchParams.from;
  const entrySource: ResultEntrySource = rawFrom === "categories" ? "categories" : rawFrom === "home" ? "home" : undefined;
  const forceFilteredResults = rawView === "results" || Boolean(rawSort);
  const hasFilters = hasActiveFilters(filters) || forceFilteredResults;
  const logoEntryLoading = rawEntry === "logo" && !hasFilters;

  return (
    <div className="min-h-screen flex flex-col">
      <HomeScrollRestorer enabled={!hasFilters} />
      <Navbar />
      
      <main className="flex-grow pt-32 pb-24 px-4 md:px-12 lg:px-20 max-w-[1600px] mx-auto w-full">
        {hasFilters ? (
          <Suspense fallback={<FilteredResultsLoading filters={filters} entrySource={entrySource} />}>
            <FilteredResultsContent filters={filters} entrySource={entrySource} />
          </Suspense>
        ) : (
          <HomeEntryLoadingGate enabled={logoEntryLoading}>
            <Suspense fallback={<HomeLandingLoading />}>
              <HomeLandingContent filters={filters} />
            </Suspense>
          </HomeEntryLoadingGate>
        )}
      </main>

      <footer className="w-full border-t border-border bg-background px-4 py-16 md:px-12 lg:px-20">
        <div className="flex w-full flex-col items-center justify-between gap-8 md:flex-row">
          <div className="text-text-soft text-[10px] font-bold tracking-widest uppercase">
            © {new Date().getFullYear()} Shaowen Si (Shawn). All rights reserved.
          </div>
          <HomeFooterActions />
        </div>
      </footer>
    </div>
  );
}
