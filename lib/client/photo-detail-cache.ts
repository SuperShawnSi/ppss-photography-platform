"use client";

const CACHE_PREFIX = "photo-detail:v1:";
const prefetchedIds = new Set<string>();
const inflight = new Map<string, Promise<void>>();

function getKey(id: string) {
  return `${CACHE_PREFIX}${id}`;
}

export function readPhotoDetailCache<T>(id: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(getKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    prefetchedIds.add(id);
    return parsed;
  } catch {
    return null;
  }
}

export function writePhotoDetailCache(id: string, data: unknown) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(getKey(id), JSON.stringify(data));
    prefetchedIds.add(id);
  } catch {
    // Ignore private mode/quota errors.
  }
}

export function prefetchPhotoDetail(id: string) {
  if (typeof window === "undefined" || !id) return;
  if (prefetchedIds.has(id)) return;
  const existing = inflight.get(id);
  if (existing) return;

  const task = fetch(`/api/photos/${id}`, { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return;
      const payload = (await response.json()) as unknown;
      writePhotoDetailCache(id, payload);
    })
    .catch(() => {
      // Best effort prefetch.
    })
    .finally(() => {
      inflight.delete(id);
    });

  inflight.set(id, task);
}
