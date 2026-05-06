export type HomeFeedCandidate = {
  id: string;
  title: string;
  src: string;
  width: number;
  height: number;
  blurDataURL?: string;
  category_name?: string;
  primaryCollectionId?: string | null;
  collectionIds?: string[];
};

export type HomeFeedBatch<T extends HomeFeedCandidate = HomeFeedCandidate> = {
  heroPhotos: T[];
  galleryPhotos: T[];
  usedIds: string[];
  resetExclusions: boolean;
};

function isLandscape<T extends HomeFeedCandidate>(photo: T) {
  return photo.width >= photo.height;
}

function rotateList<T>(items: T[], offset: number) {
  if (items.length <= 1) return items;
  const normalized = ((offset % items.length) + items.length) % items.length;
  if (normalized === 0) return items;
  return [...items.slice(normalized), ...items.slice(0, normalized)];
}

function dedupeCandidates<T extends HomeFeedCandidate>(items: T[]) {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push({
      ...item,
      collectionIds: Array.from(new Set((item.collectionIds ?? []).filter(Boolean))),
    });
  }
  return unique;
}

function getCollectionKey<T extends HomeFeedCandidate>(photo: T) {
  if (photo.primaryCollectionId?.trim()) return photo.primaryCollectionId.trim();
  const firstCollectionId = (photo.collectionIds ?? []).find((item) => item.trim());
  return firstCollectionId?.trim() ?? null;
}

function pickWithCollectionCap<T extends HomeFeedCandidate>(items: T[], count: number, cap: number) {
  if (count <= 0 || items.length === 0) return [] as T[];

  const picked: T[] = [];
  const collectionCounts = new Map<string, number>();

  for (const item of items) {
    if (picked.length >= count) break;
    const collectionKey = getCollectionKey(item);
    if (collectionKey) {
      const current = collectionCounts.get(collectionKey) ?? 0;
      if (current >= cap) continue;
      collectionCounts.set(collectionKey, current + 1);
    }
    picked.push(item);
  }

  if (picked.length >= count) {
    return picked;
  }

  const pickedIds = new Set(picked.map((item) => item.id));
  for (const item of items) {
    if (picked.length >= count) break;
    if (pickedIds.has(item.id)) continue;
    picked.push(item);
  }

  return picked;
}

function pickHeroPhotos<T extends HomeFeedCandidate>(items: T[], heroCount: number, maxHeroPerCollection: number) {
  if (heroCount <= 0) return [] as T[];
  const landscapes = items.filter(isLandscape);
  return pickWithCollectionCap(landscapes, heroCount, Math.max(1, maxHeroPerCollection));
}

function pickGalleryPhotos<T extends HomeFeedCandidate>(
  items: T[],
  galleryCount: number,
  heroIds: Set<string>,
  maxGalleryPerCollection: number,
) {
  if (galleryCount <= 0) return [] as T[];
  const remaining = items.filter((item) => !heroIds.has(item.id));
  return pickWithCollectionCap(remaining, galleryCount, Math.max(1, maxGalleryPerCollection));
}

export function buildHomeFeedBatch<T extends HomeFeedCandidate>(
  candidates: T[],
  options: {
    heroCount?: number;
    galleryCount?: number;
    excludeIds?: Iterable<string>;
    rotationOffset?: number;
    maxHeroPerCollection?: number;
    maxGalleryPerCollection?: number;
  } = {},
): HomeFeedBatch<T> {
  const {
    heroCount = 5,
    galleryCount = 24,
    excludeIds = [],
    rotationOffset = 0,
    maxHeroPerCollection = 1,
    maxGalleryPerCollection = 2,
  } = options;

  const uniqueCandidates = dedupeCandidates(candidates);
  const excluded = new Set(Array.from(excludeIds));
  const requiredHeroLandscapeCount = Math.min(heroCount, uniqueCandidates.filter(isLandscape).length);
  const minimumBatchSize = Math.min(heroCount + galleryCount, uniqueCandidates.length);

  let sourceCandidates = uniqueCandidates.filter((item) => !excluded.has(item.id));
  let resetExclusions = false;

  if (
    excluded.size > 0 &&
    (sourceCandidates.length < minimumBatchSize ||
      sourceCandidates.filter(isLandscape).length < requiredHeroLandscapeCount)
  ) {
    sourceCandidates = uniqueCandidates;
    resetExclusions = true;
  }

  const rotatedCandidates = rotateList(sourceCandidates, rotationOffset);
  const heroPhotos = pickHeroPhotos(rotatedCandidates, heroCount, maxHeroPerCollection);
  const heroIds = new Set(heroPhotos.map((item) => item.id));
  const galleryPhotos = pickGalleryPhotos(rotatedCandidates, galleryCount, heroIds, maxGalleryPerCollection);

  return {
    heroPhotos,
    galleryPhotos,
    usedIds: [...heroPhotos, ...galleryPhotos].map((item) => item.id),
    resetExclusions,
  };
}
