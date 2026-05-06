import { describe, expect, it } from "vitest";
import { buildHomeCollectionsCategoryPage } from "@/lib/gallery/home-collections";

function makeCategory(id: string, slug = id) {
  return {
    id,
    name: id.toUpperCase(),
    slug,
    sort_order: 0,
  };
}

describe("buildHomeCollectionsCategoryPage", () => {
  it("treats fewer than the limit of non-empty collections as a terminal page", () => {
    const categories = [
      makeCategory("a"),
      makeCategory("b"),
      makeCategory("c"),
      makeCategory("d"),
      makeCategory("e"),
      makeCategory("f"),
      makeCategory("g"),
    ];

    const page = buildHomeCollectionsCategoryPage({
      categories,
      nonEmptyCategoryIds: new Set(["a", "c", "e", "g"]),
      limit: 6,
      randomOffset: 0,
    });

    expect(page.items.map((item) => item.id)).toEqual(["a", "c", "e", "g"]);
    expect(page.nextCursor).toBeNull();
  });

  it("computes next cursor using only non-empty collections", () => {
    const categories = [
      makeCategory("a"),
      makeCategory("b"),
      makeCategory("c"),
      makeCategory("d"),
      makeCategory("e"),
      makeCategory("f"),
      makeCategory("g"),
    ];

    const firstPage = buildHomeCollectionsCategoryPage({
      categories,
      nonEmptyCategoryIds: new Set(["a", "c", "d", "f", "g"]),
      limit: 3,
      randomOffset: 0,
    });

    expect(firstPage.items.map((item) => item.id)).toEqual(["a", "c", "d"]);
    expect(firstPage.nextCursor).not.toBeNull();

    const secondPage = buildHomeCollectionsCategoryPage({
      categories,
      nonEmptyCategoryIds: new Set(["a", "c", "d", "f", "g"]),
      limit: 3,
      cursor: firstPage.nextCursor,
    });

    expect(secondPage.items.map((item) => item.id)).toEqual(["f", "g", "a"]);
  });

  it("applies excludeSlug after filtering to non-empty collections", () => {
    const categories = [
      makeCategory("a"),
      makeCategory("b"),
      makeCategory("c"),
      makeCategory("d"),
    ];

    const page = buildHomeCollectionsCategoryPage({
      categories,
      nonEmptyCategoryIds: new Set(["a", "b", "d"]),
      limit: 3,
      excludeSlug: "b",
      randomOffset: 0,
    });

    expect(page.items.map((item) => item.slug)).toEqual(["a", "d"]);
    expect(page.nextCursor).toBeNull();
  });
});
