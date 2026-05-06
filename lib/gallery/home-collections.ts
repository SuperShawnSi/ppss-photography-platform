import { createClient } from "@/lib/supabase/server";

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  sort_order: number | null;
};

type CategoryPreviewPhotoRow = {
  id: string;
  title: string | null;
  r2_key: string;
  thumbnail_key: string | null;
  blur_data_url: string | null;
  width: number | null;
  height: number | null;
  created_at: string | null;
};

export type HomeCollectionPreview = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  createdAt: string;
};

export type HomeCollectionItem = {
  id: string;
  name: string;
  slug: string;
  photoCount: number;
  previews: HomeCollectionPreview[];
};

export type HomeCollectionsCursorPage = {
  items: HomeCollectionItem[];
  nextCursor: string | null;
};

const HOME_COLLECTION_PAGE_SIZE = 6;
const HOME_COLLECTION_PREVIEW_LIMIT = 3;
const THUMBNAIL_VERSION = (process.env.NEXT_PUBLIC_THUMBNAIL_VERSION ?? "").trim();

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

function normalizeLimit(limit?: number) {
  if (!Number.isFinite(limit)) return HOME_COLLECTION_PAGE_SIZE;
  return Math.max(3, Math.min(10, Math.floor(limit ?? HOME_COLLECTION_PAGE_SIZE)));
}

function pickRandomOffset(total: number) {
  if (total <= 1) return 0;
  return Math.floor(Math.random() * total);
}

async function fetchCategoryLatestPreviews(
  supabase: Awaited<ReturnType<typeof createClient>>,
  category: CategoryRow,
  publicDomain: string,
): Promise<HomeCollectionItem | null> {
  const { data, error } = await supabase
    .from("photos")
    .select("id,title,r2_key,thumbnail_key,blur_data_url,width,height,created_at,photo_collections!inner(category_id)")
    .eq("is_published", true)
    .eq("photo_collections.category_id", category.id)
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(HOME_COLLECTION_PREVIEW_LIMIT);

  if (error) {
    throw error;
  }

  const previews: HomeCollectionPreview[] = [];
  const seenPhotoIds = new Set<string>();

  for (const raw of (data as CategoryPreviewPhotoRow[] | null) ?? []) {
    if (!raw?.id || seenPhotoIds.has(raw.id)) continue;
    seenPhotoIds.add(raw.id);
    previews.push({
      id: raw.id,
      title: raw.title ?? "Untitled",
      src: buildThumbnailUrl(publicDomain, raw.thumbnail_key || raw.r2_key),
      blurDataURL: raw.blur_data_url ?? undefined,
      width: raw.width ?? 1200,
      height: raw.height ?? 800,
      createdAt: raw.created_at ?? "",
    });
  }

  if (previews.length === 0) {
    return null;
  }

  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    photoCount: previews.length,
    previews,
  };
}

function buildRotatedCategories<T>(categories: T[], offset: number) {
  if (categories.length === 0) return categories;
  const start = offset % categories.length;
  if (start === 0) return categories;
  return [...categories.slice(start), ...categories.slice(0, start)];
}

export function buildHomeCollectionsCategoryPage<T extends { id: string; slug: string }>({
  categories,
  nonEmptyCategoryIds,
  cursor,
  limit = HOME_COLLECTION_PAGE_SIZE,
  excludeSlug,
  randomOffset,
}: {
  categories: T[];
  nonEmptyCategoryIds: Set<string>;
  cursor?: string | null;
  limit?: number;
  excludeSlug?: string;
  randomOffset?: number;
}) {
  const nonEmptyCategories = categories.filter(
    (category) => nonEmptyCategoryIds.has(category.id) && category.slug !== excludeSlug,
  );

  if (nonEmptyCategories.length === 0) {
    return { items: [] as T[], nextCursor: null };
  }

  const safeLimit = Math.min(normalizeLimit(limit), nonEmptyCategories.length);
  const startOffset =
    cursor !== undefined && cursor !== null
      ? decodeCursor(cursor) % nonEmptyCategories.length
      : (randomOffset ?? pickRandomOffset(nonEmptyCategories.length)) % nonEmptyCategories.length;

  const items = buildRotatedCategories(nonEmptyCategories, startOffset).slice(0, safeLimit);
  if (nonEmptyCategories.length <= safeLimit) {
    return { items, nextCursor: null };
  }

  return {
    items,
    nextCursor: encodeCursor((startOffset + safeLimit) % nonEmptyCategories.length),
  };
}

export async function getHomeCollectionsCursorPage({
  cursor,
  limit = HOME_COLLECTION_PAGE_SIZE,
  excludeSlug,
}: {
  cursor?: string | null;
  limit?: number;
  excludeSlug?: string;
} = {}): Promise<HomeCollectionsCursorPage> {
  try {
    const supabase = await createClient();
    const publicDomain = process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? "";
    if (!publicDomain) {
      return { items: [], nextCursor: null };
    }

    const { data, error } = await supabase
      .from("categories")
      .select("id,name,slug,sort_order")
      .order("sort_order", { ascending: true });
    if (error) throw error;

    const allCategories = (data as CategoryRow[] | null) ?? [];
    if (allCategories.length === 0) {
      return { items: [], nextCursor: null };
    }

    const { data: publishedPhotos, error: publishedPhotosError } = await supabase
      .from("photos")
      .select("id,photo_collections(category_id)")
      .eq("is_published", true);
    if (publishedPhotosError) throw publishedPhotosError;

    const nonEmptyCategoryIds = new Set<string>();
    for (const photo of (publishedPhotos ?? []) as Array<{ photo_collections?: Array<{ category_id?: string | null }> | null }>) {
      for (const collection of photo.photo_collections ?? []) {
        const categoryId = collection?.category_id?.trim();
        if (categoryId) {
          nonEmptyCategoryIds.add(categoryId);
        }
      }
    }

    const { items: orderedCategories, nextCursor } = buildHomeCollectionsCategoryPage({
      categories: allCategories,
      nonEmptyCategoryIds,
      cursor,
      limit,
      excludeSlug,
    });
    if (orderedCategories.length === 0) {
      return { items: [], nextCursor: null };
    }

    const maybeCollections = await Promise.all(
      orderedCategories.map((category) => fetchCategoryLatestPreviews(supabase, category, publicDomain)),
    );
    const items = maybeCollections.filter((item): item is HomeCollectionItem => Boolean(item));

    return {
      items,
      nextCursor,
    };
  } catch (error) {
    console.error("Error fetching home collections cursor page:", error);
    return { items: [], nextCursor: null };
  }
}
