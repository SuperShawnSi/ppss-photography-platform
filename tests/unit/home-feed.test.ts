import { describe, expect, it } from "vitest";
import { buildHomeFeedBatch, type HomeFeedCandidate } from "@/lib/gallery/home-feed";

function makeCandidate(
  id: string,
  {
    width = 1200,
    height = 800,
    primaryCollectionId,
  }: {
    width?: number;
    height?: number;
    primaryCollectionId?: string | null;
  } = {},
): HomeFeedCandidate {
  return {
    id,
    title: id,
    src: `https://example.com/${id}.jpg`,
    width,
    height,
    primaryCollectionId: primaryCollectionId ?? null,
    collectionIds: primaryCollectionId ? [primaryCollectionId] : [],
  };
}

describe("buildHomeFeedBatch", () => {
  it("selects landscape hero photos and excludes them from the gallery", () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, index) =>
        makeCandidate(`landscape-${index + 1}`, { width: 1600, height: 1000, primaryCollectionId: `c-${index + 1}` }),
      ),
      ...Array.from({ length: 30 }, (_, index) =>
        makeCandidate(`portrait-${index + 1}`, { width: 900, height: 1300, primaryCollectionId: `p-${index + 1}` }),
      ),
    ];

    const batch = buildHomeFeedBatch(candidates, {
      heroCount: 5,
      galleryCount: 12,
      rotationOffset: 0,
    });

    expect(batch.heroPhotos).toHaveLength(5);
    expect(batch.galleryPhotos).toHaveLength(12);
    expect(batch.heroPhotos.every((photo) => photo.width >= photo.height)).toBe(true);
    expect(batch.galleryPhotos.some((photo) => batch.heroPhotos.some((hero) => hero.id === photo.id))).toBe(false);
  });

  it("returns a disjoint refresh batch when exclude ids still leave enough candidates", () => {
    const candidates = Array.from({ length: 70 }, (_, index) =>
      makeCandidate(`photo-${index + 1}`, {
        width: index % 3 === 0 ? 1500 : 900,
        height: index % 3 === 0 ? 1000 : 1300,
        primaryCollectionId: `collection-${(index % 12) + 1}`,
      }),
    );

    const first = buildHomeFeedBatch(candidates, {
      heroCount: 5,
      galleryCount: 20,
      rotationOffset: 0,
    });
    const second = buildHomeFeedBatch(candidates, {
      heroCount: 5,
      galleryCount: 20,
      excludeIds: first.usedIds,
      rotationOffset: 11,
    });

    expect(second.resetExclusions).toBe(false);
    expect(second.usedIds.some((id) => first.usedIds.includes(id))).toBe(false);
  });

  it("caps gallery concentration per collection when alternatives exist", () => {
    const dominant = Array.from({ length: 12 }, (_, index) =>
      makeCandidate(`dominant-${index + 1}`, { primaryCollectionId: "dominant" }),
    );
    const alternatives = Array.from({ length: 10 }, (_, index) =>
      makeCandidate(`alt-${index + 1}`, { primaryCollectionId: `alt-${(index % 5) + 1}` }),
    );

    const batch = buildHomeFeedBatch([...dominant, ...alternatives], {
      heroCount: 0,
      galleryCount: 10,
      maxGalleryPerCollection: 2,
      rotationOffset: 0,
    });

    const counts = new Map<string, number>();
    for (const photo of batch.galleryPhotos) {
      const key = photo.primaryCollectionId ?? "none";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });
});
