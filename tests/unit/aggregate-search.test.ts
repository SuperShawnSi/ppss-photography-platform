import { describe, expect, it } from "vitest";
import {
  extractPublishedTagOptions,
  findAggregateSearchPhotoIds,
  resolveAggregateSearchPhotoIdsFromSupabase,
  type AggregateSearchCollectionLink,
  type AggregateSearchPhotoRow,
  type AggregateSearchTagLink,
} from "@/lib/gallery/aggregate-search";

function makePhoto(overrides: Partial<AggregateSearchPhotoRow>): AggregateSearchPhotoRow {
  return {
    id: overrides.id ?? "photo-1",
    title: overrides.title ?? "Untitled",
    description: overrides.description ?? null,
    location: overrides.location ?? null,
    make: overrides.make ?? null,
    model: overrides.model ?? null,
    lens: overrides.lens ?? null,
    focal_length: overrides.focal_length ?? null,
    aperture: overrides.aperture ?? null,
    shutter_speed: overrides.shutter_speed ?? null,
    iso: overrides.iso ?? null,
    taken_at: overrides.taken_at ?? null,
    is_published: overrides.is_published ?? true,
  };
}

function makeTagLink(photoId: string, id: string, name: string, slug = name): AggregateSearchTagLink {
  return {
    photo_id: photoId,
    tags: { id, name, slug },
  };
}

function makeCollectionLink(photoId: string, id: string, name: string, slug = name): AggregateSearchCollectionLink {
  return {
    photo_id: photoId,
    categories: { id, name, slug },
  };
}

describe("findAggregateSearchPhotoIds", () => {
  const photos: AggregateSearchPhotoRow[] = [
    makePhoto({
      id: "p1",
      title: "Golden Alley",
      description: "Night walk after rain",
      location: "Bangkok",
      iso: 400,
      shutter_speed: "1/125",
    }),
    makePhoto({
      id: "p2",
      title: "Quiet Portrait",
      lens: "Canon EF 50mm f/1.8",
      focal_length: "50mm",
      aperture: "f/1.8",
      taken_at: "2026-03-10T12:34:56.000Z",
    }),
  ];

  const tagLinks: AggregateSearchTagLink[] = [
    makeTagLink("p1", "t1", "Street Life", "street-life"),
    makeTagLink("p2", "t2", "Portrait", "portrait"),
  ];

  const collectionLinks: AggregateSearchCollectionLink[] = [
    makeCollectionLink("p1", "c1", "Bangkok Nights", "bangkok-nights"),
    makeCollectionLink("p2", "c2", "Actions", "actions"),
  ];

  it("matches metadata, exif, tags, and collections in one aggregate search", () => {
    expect(findAggregateSearchPhotoIds("bangkok", photos, tagLinks, collectionLinks)).toEqual(["p1"]);
    expect(findAggregateSearchPhotoIds("50mm", photos, tagLinks, collectionLinks)).toEqual(["p2"]);
    expect(findAggregateSearchPhotoIds("street-life", photos, tagLinks, collectionLinks)).toEqual(["p1"]);
    expect(findAggregateSearchPhotoIds("actions", photos, tagLinks, collectionLinks)).toEqual(["p2"]);
    expect(findAggregateSearchPhotoIds("1/125", photos, tagLinks, collectionLinks)).toEqual(["p1"]);
    expect(findAggregateSearchPhotoIds("2026-03-10", photos, tagLinks, collectionLinks)).toEqual(["p2"]);
  });

  it("deduplicates matches when the same photo matches multiple fields", () => {
    expect(findAggregateSearchPhotoIds("portrait", photos, tagLinks, collectionLinks)).toEqual(["p2"]);
  });

  it("treats spaces and OR as disjunction, while + & AND require intersection", () => {
    expect(findAggregateSearchPhotoIds("bangkok portrait", photos, tagLinks, collectionLinks)).toEqual(["p1", "p2"]);
    expect(findAggregateSearchPhotoIds("bangkok OR portrait", photos, tagLinks, collectionLinks)).toEqual(["p1", "p2"]);
    expect(findAggregateSearchPhotoIds("bangkok+portrait", photos, tagLinks, collectionLinks)).toEqual([]);
    expect(findAggregateSearchPhotoIds("canon & 50mm", photos, tagLinks, collectionLinks)).toEqual(["p2"]);
    expect(findAggregateSearchPhotoIds("bangkok AND 400", photos, tagLinks, collectionLinks)).toEqual(["p1"]);
  });

  it("returns all ids when keyword is empty", () => {
    expect(findAggregateSearchPhotoIds("", photos, tagLinks, collectionLinks)).toEqual(["p1", "p2"]);
  });
});

describe("extractPublishedTagOptions", () => {
  it("keeps only tags attached to published photos and sorts alphabetically", () => {
    const photos: AggregateSearchPhotoRow[] = [
      makePhoto({ id: "p1", is_published: true }),
      makePhoto({ id: "p2", is_published: false }),
      makePhoto({ id: "p3", is_published: true }),
    ];

    const tagLinks: AggregateSearchTagLink[] = [
      makeTagLink("p1", "t1", "Street", "street"),
      makeTagLink("p1", "t1", "Street", "street"),
      makeTagLink("p2", "t2", "Hidden", "hidden"),
      makeTagLink("p3", "t1", "Street", "street"),
      makeTagLink("p3", "t3", "Neon", "neon"),
    ];

    expect(extractPublishedTagOptions(photos, tagLinks)).toEqual([
      { id: "t3", name: "Neon", slug: "neon", usageCount: 1 },
      { id: "t1", name: "Street", slug: "street", usageCount: 2 },
    ]);
  });
});

describe("resolveAggregateSearchPhotoIdsFromSupabase", () => {
  it("preserves boolean operators before evaluating aggregate search groups", async () => {
    const photos: AggregateSearchPhotoRow[] = [
      makePhoto({ id: "p1", location: "Bangkok" }),
      makePhoto({ id: "p2", lens: "Canon 50mm" }),
    ];

    const createQuery = (data: unknown) => {
      const query = {
        eq() {
          return query;
        },
        in() {
          return query;
        },
        then(resolve: (value: { data: unknown; error: null }) => unknown) {
          return Promise.resolve(resolve({ data, error: null }));
        },
      };
      return query;
    };

    const supabase = {
      from(table: string) {
        if (table === "photos") {
          return {
            select() {
              return createQuery(photos);
            },
          };
        }

        if (table === "photo_tags") {
          return {
            select() {
              return createQuery([]);
            },
          };
        }

        if (table === "photo_collections") {
          return {
            select() {
              return createQuery([]);
            },
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      },
    };

    await expect(resolveAggregateSearchPhotoIdsFromSupabase(supabase, "bangkok+canon", { publicOnly: true })).resolves.toEqual([]);
    await expect(resolveAggregateSearchPhotoIdsFromSupabase(supabase, "bangkok canon", { publicOnly: true })).resolves.toEqual(["p1", "p2"]);
  });
});
