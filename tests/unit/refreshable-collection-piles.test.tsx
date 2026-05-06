import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RefreshableCollectionPiles, type CollectionPileItem } from "@/components/gallery/RefreshableScatteredGallery";

function makeCollection(id: string, name: string): CollectionPileItem {
  return {
    id,
    name,
    slug: id,
    photoCount: 3,
    previews: [
      {
        id: `${id}-p1`,
        title: `${name} 1`,
        src: "https://example.com/p1.jpg",
        width: 1200,
        height: 800,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: `${id}-p2`,
        title: `${name} 2`,
        src: "https://example.com/p2.jpg",
        width: 1200,
        height: 800,
        createdAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: `${id}-p3`,
        title: `${name} 3`,
        src: "https://example.com/p3.jpg",
        width: 1200,
        height: 800,
        createdAt: "2026-01-03T00:00:00.000Z",
      },
    ],
  };
}

describe("RefreshableCollectionPiles", () => {
  afterEach(() => {
    cleanup();
  });

  it("updates visible cards when incoming items change", async () => {
    const firstBatch = [makeCollection("a", "Alpha"), makeCollection("b", "Bravo"), makeCollection("c", "Charlie")];
    const secondBatch = [makeCollection("d", "Delta"), makeCollection("e", "Echo"), makeCollection("f", "Foxtrot")];

    const { rerender } = render(<RefreshableCollectionPiles items={firstBatch} />);

    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByText("Delta")).not.toBeInTheDocument();

    rerender(<RefreshableCollectionPiles items={secondBatch} />);

    await waitFor(() => {
      expect(screen.getByText("Delta")).toBeInTheDocument();
      expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    });
  });
});
