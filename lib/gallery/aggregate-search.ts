export type AggregateSearchPhotoRow = {
  id: string;
  title?: string | null;
  description?: string | null;
  location?: string | null;
  make?: string | null;
  model?: string | null;
  lens?: string | null;
  focal_length?: string | null;
  aperture?: string | null;
  shutter_speed?: string | null;
  iso?: number | null;
  taken_at?: string | null;
  is_published?: boolean | null;
};

type AggregateEntity = {
  id: string;
  name: string;
  slug: string;
};

export type AggregateSearchTagLink = {
  photo_id: string;
  tags: AggregateEntity | AggregateEntity[] | null;
};

export type AggregateSearchCollectionLink = {
  photo_id: string;
  categories: AggregateEntity | AggregateEntity[] | null;
};

export type PublishedTagOption = {
  id: string;
  name: string;
  slug: string;
  usageCount: number;
};

type QueryResult = {
  data: unknown;
  error: unknown;
};

type AggregateSearchQuery = PromiseLike<QueryResult> & {
  eq: (column: string, value: unknown) => AggregateSearchQuery;
  in: (column: string, values: string[]) => AggregateSearchQuery;
};

type AggregateSearchClient = {
  from: (table: string) => {
    select: (columns: string) => AggregateSearchQuery;
  };
};

function normalizeSearchText(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function compactSearchText(value: string) {
  return value.replace(/\s+/g, "");
}

function normalizeKeyword(keyword: string) {
  return normalizeSearchText(keyword);
}

function parseAggregateSearchGroups(keyword: string) {
  const prepared = String(keyword ?? "")
    .replace(/[+&]/g, " __AND__ ")
    .replace(/\bAND\b/gi, " __AND__ ")
    .replace(/\bOR\b/gi, " __OR__ ");

  const tokens = prepared
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const groups: string[][] = [];
  let currentGroup: string[] = [];
  let expectsAnd = false;

  for (const token of tokens) {
    if (token === "__OR__") {
      if (currentGroup.length > 0) {
        groups.push(currentGroup);
        currentGroup = [];
      }
      expectsAnd = false;
      continue;
    }

    if (token === "__AND__") {
      expectsAnd = currentGroup.length > 0;
      continue;
    }

    const normalized = normalizeKeyword(token);
    if (!normalized) {
      expectsAnd = false;
      continue;
    }

    if (currentGroup.length === 0) {
      currentGroup = [normalized];
      expectsAnd = false;
      continue;
    }

    if (expectsAnd) {
      currentGroup.push(normalized);
      expectsAnd = false;
      continue;
    }

    groups.push(currentGroup);
    currentGroup = [normalized];
  }

  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  return groups;
}

function toEntityList(value: AggregateEntity | AggregateEntity[] | null | undefined) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function buildTagsByPhotoId(tagLinks: AggregateSearchTagLink[]) {
  const tagsByPhotoId = new Map<string, AggregateEntity[]>();

  for (const link of tagLinks) {
    const photoId = String(link.photo_id ?? "");
    if (!photoId) continue;
    const existing = tagsByPhotoId.get(photoId) ?? [];
    tagsByPhotoId.set(photoId, [...existing, ...toEntityList(link.tags)]);
  }

  return tagsByPhotoId;
}

function buildCollectionsByPhotoId(collectionLinks: AggregateSearchCollectionLink[]) {
  const collectionsByPhotoId = new Map<string, AggregateEntity[]>();

  for (const link of collectionLinks) {
    const photoId = String(link.photo_id ?? "");
    if (!photoId) continue;
    const existing = collectionsByPhotoId.get(photoId) ?? [];
    collectionsByPhotoId.set(photoId, [...existing, ...toEntityList(link.categories)]);
  }

  return collectionsByPhotoId;
}

function buildTakenAtSearchTerms(value: string | null | undefined) {
  if (!value) return [];

  const terms = new Set<string>();
  terms.add(value);

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    const year = String(parsed.getUTCFullYear());
    const month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
    const day = String(parsed.getUTCDate()).padStart(2, "0");
    terms.add(`${year}-${month}-${day}`);
    terms.add(`${year}-${month}`);
    terms.add(year);
  }

  return Array.from(terms);
}

export function findAggregateSearchPhotoIds(
  keyword: string,
  photos: AggregateSearchPhotoRow[],
  tagLinks: AggregateSearchTagLink[],
  collectionLinks: AggregateSearchCollectionLink[],
) {
  const groups = parseAggregateSearchGroups(keyword);
  if (groups.length === 0) {
    return photos.map((photo) => photo.id);
  }

  const tagsByPhotoId = buildTagsByPhotoId(tagLinks);
  const collectionsByPhotoId = buildCollectionsByPhotoId(collectionLinks);

  return photos
    .filter((photo) => {
      const tags = tagsByPhotoId.get(photo.id) ?? [];
      const collections = collectionsByPhotoId.get(photo.id) ?? [];
      const fields = [
        photo.title,
        photo.description,
        photo.location,
        photo.make,
        photo.model,
        photo.lens,
        photo.focal_length,
        photo.aperture,
        photo.shutter_speed,
        typeof photo.iso === "number" ? String(photo.iso) : null,
        ...buildTakenAtSearchTerms(photo.taken_at),
        ...tags.flatMap((tag) => [tag.name, tag.slug]),
        ...collections.flatMap((collection) => [collection.name, collection.slug]),
      ];

      const normalizedFields = fields.map((field) => normalizeSearchText(field)).filter(Boolean);
      const spacedHaystack = normalizedFields.join(" ");
      const compactHaystack = compactSearchText(spacedHaystack);

      return groups.some((group) =>
        group.every((term) => {
          const compactTerm = compactSearchText(term);
          return spacedHaystack.includes(term) || compactHaystack.includes(compactTerm);
        }),
      );
    })
    .map((photo) => photo.id);
}

export function extractPublishedTagOptions(
  photos: AggregateSearchPhotoRow[],
  tagLinks: AggregateSearchTagLink[],
): PublishedTagOption[] {
  const publishedPhotoIds = new Set(
    photos
      .filter((photo) => photo.is_published !== false)
      .map((photo) => String(photo.id))
      .filter(Boolean),
  );

  const usageMap = new Map<string, PublishedTagOption & { photoIds: Set<string> }>();

  for (const link of tagLinks) {
    const photoId = String(link.photo_id ?? "");
    if (!photoId || !publishedPhotoIds.has(photoId)) continue;

    for (const tag of toEntityList(link.tags)) {
      if (!tag?.id) continue;
      const existing = usageMap.get(tag.id) ?? {
        id: tag.id,
        name: tag.name,
        slug: tag.slug,
        usageCount: 0,
        photoIds: new Set<string>(),
      };

      if (!existing.photoIds.has(photoId)) {
        existing.photoIds.add(photoId);
        existing.usageCount += 1;
      }

      usageMap.set(tag.id, existing);
    }
  }

  return Array.from(usageMap.values())
    .sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" }))
    .map((tag) => ({
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      usageCount: tag.usageCount,
    }));
}

export async function resolveAggregateSearchPhotoIdsFromSupabase(
  supabaseClient: unknown,
  keyword?: string | null,
  options?: { publicOnly?: boolean },
) {
  const supabase = supabaseClient as AggregateSearchClient;
  const rawKeyword = String(keyword ?? "").trim();
  if (!rawKeyword) {
    return null;
  }

  let photoQuery = supabase
    .from("photos")
    .select("id,title,description,location,make,model,lens,focal_length,aperture,shutter_speed,iso,taken_at,is_published");

  if (options?.publicOnly !== false) {
    photoQuery = photoQuery.eq("is_published", true);
  }

  const { data: photoRows, error: photoError } = await photoQuery;
  if (photoError) {
    throw photoError;
  }

  const photos = ((photoRows as AggregateSearchPhotoRow[] | null) ?? []).map((photo) => ({
    ...photo,
    id: String(photo.id),
  }));

  const photoIds = photos.map((photo) => photo.id).filter(Boolean);
  if (photoIds.length === 0) {
    return [];
  }

  const [{ data: rawTagLinks, error: tagError }, { data: rawCollectionLinks, error: collectionError }] = await Promise.all([
    supabase.from("photo_tags").select("photo_id,tags(id,name,slug)").in("photo_id", photoIds),
    supabase.from("photo_collections").select("photo_id,categories(id,name,slug)").in("photo_id", photoIds),
  ]);

  if (tagError) {
    throw tagError;
  }

  if (collectionError) {
    throw collectionError;
  }

  return findAggregateSearchPhotoIds(
    rawKeyword,
    photos,
    (rawTagLinks as AggregateSearchTagLink[] | null) ?? [],
    (rawCollectionLinks as AggregateSearchCollectionLink[] | null) ?? [],
  );
}

export async function fetchPublishedTagOptionsFromSupabase(supabaseClient: unknown) {
  const supabase = supabaseClient as AggregateSearchClient;
  const { data: photoRows, error: photoError } = await supabase
    .from("photos")
    .select("id,is_published")
    .eq("is_published", true);

  if (photoError) {
    throw photoError;
  }

  const photos = ((photoRows as AggregateSearchPhotoRow[] | null) ?? []).map((photo) => ({
    ...photo,
    id: String(photo.id),
  }));

  const photoIds = photos.map((photo) => photo.id).filter(Boolean);
  if (photoIds.length === 0) {
    return [];
  }

  const { data: rawTagLinks, error: tagError } = await supabase
    .from("photo_tags")
    .select("photo_id,tags(id,name,slug)")
    .in("photo_id", photoIds);

  if (tagError) {
    throw tagError;
  }

  return extractPublishedTagOptions(photos, (rawTagLinks as AggregateSearchTagLink[] | null) ?? []);
}
