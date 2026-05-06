export type FilterSort = "newest" | "oldest" | "title_asc" | "title_desc";

export type GalleryFilters = {
  category?: string;
  q?: string;
  tags: string[];
  focalMin?: number;
  focalMax?: number;
  apertureMin?: number;
  apertureMax?: number;
  sort?: FilterSort;
};

type SearchParamValue = string | string[] | undefined;

function firstValue(value: SearchParamValue) {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function parseNumber(value: string | undefined) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseTags(value: SearchParamValue, raw: Record<string, SearchParamValue>) {
  const fromTag = Array.isArray(value) ? value : value ? [value] : [];
  const fromTags = firstValue(raw.tags)
    ?.split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  const merged = [...fromTag, ...(fromTags ?? [])].map((tag) => tag.trim()).filter(Boolean);
  return Array.from(new Set(merged));
}

function parseSort(value: string | undefined): FilterSort | undefined {
  if (value === "oldest") return "oldest";
  if (value === "newest") return "newest";
  if (value === "title_asc") return "title_asc";
  if (value === "title_desc") return "title_desc";
  return undefined;
}

export function parseFilterSearchParams(raw: Record<string, SearchParamValue>): GalleryFilters {
  const category = firstValue(raw.category)?.trim() || undefined;
  const q = (firstValue(raw.q) ?? firstValue(raw.search))?.trim() || undefined;
  const tags = parseTags(raw.tag, raw);

  return {
    category,
    q,
    tags,
    focalMin: parseNumber(firstValue(raw.focalMin)),
    focalMax: parseNumber(firstValue(raw.focalMax)),
    apertureMin: parseNumber(firstValue(raw.apertureMin)),
    apertureMax: parseNumber(firstValue(raw.apertureMax)),
    sort: parseSort(firstValue(raw.sort)),
  };
}

export function buildFilterHref(
  current: GalleryFilters,
  patch: Partial<GalleryFilters>,
  pathname = "/",
) {
  const hasSortPatch = Object.prototype.hasOwnProperty.call(patch, "sort");
  const next: GalleryFilters = {
    ...current,
    ...patch,
    tags: patch.tags ?? current.tags,
    sort: hasSortPatch ? patch.sort : current.sort,
  };

  const params = new URLSearchParams();
  if (next.category) params.set("category", next.category);
  if (next.q) params.set("q", next.q);
  for (const tag of next.tags) {
    params.append("tag", tag);
  }
  if (typeof next.focalMin === "number") params.set("focalMin", String(next.focalMin));
  if (typeof next.focalMax === "number") params.set("focalMax", String(next.focalMax));
  if (typeof next.apertureMin === "number") params.set("apertureMin", String(next.apertureMin));
  if (typeof next.apertureMax === "number") params.set("apertureMax", String(next.apertureMax));
  if (next.sort) params.set("sort", next.sort);

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
