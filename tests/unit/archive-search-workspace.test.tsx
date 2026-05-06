import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArchiveSearchWorkspace } from "@/components/gallery/ArchiveSearchWorkspace";

const push = vi.fn();
const replace = vi.fn();
const prefetch = vi.fn();

let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, prefetch }),
  useSearchParams: () => currentSearchParams,
}));

describe("ArchiveSearchWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentSearchParams = new URLSearchParams("category=2026&tag=thaitown");
  });

  afterEach(() => {
    cleanup();
  });

  it("hydrates selected filters from the current URL even when initial filters are stale", () => {
    render(
      <ArchiveSearchWorkspace
        initialFilters={{ tags: [] }}
        categories={[
          { id: "c-1", name: "2026", slug: "2026" },
          { id: "c-2", name: "2025", slug: "2025" },
        ]}
        tags={[
          { id: "t-1", name: "thaitown", slug: "thaitown" },
          { id: "t-2", name: "night", slug: "night" },
        ]}
      />,
    );

    return waitFor(() => {
      expect(screen.getByRole("button", { name: /2026/i })).toHaveTextContent("Selected");
      expect(screen.getByRole("button", { name: "#thaitown" })).toHaveClass("bg-foreground/12");
    });
  });

  it("applies URL-driven filters to the gallery without showing the empty-selection hint", () => {
    render(
      <ArchiveSearchWorkspace
        initialFilters={{ tags: [] }}
        categories={[{ id: "c-1", name: "2026", slug: "2026" }]}
        tags={[{ id: "t-1", name: "thaitown", slug: "thaitown" }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /apply to gallery/i }));

    expect(push).toHaveBeenCalledWith("/?category=2026&tag=thaitown&from=categories");
    expect(screen.queryByText("Please select at least one filter.")).not.toBeInTheDocument();
  });

  it("renders categories and tags in ascending dictionary order by default", () => {
    currentSearchParams = new URLSearchParams();

    render(
      <ArchiveSearchWorkspace
        initialFilters={{ tags: [] }}
        categories={[
          { id: "c-2", name: "Bravo", slug: "bravo" },
          { id: "c-3", name: "Charlie", slug: "charlie" },
          { id: "c-1", name: "Alpha", slug: "alpha" },
        ]}
        tags={[
          { id: "t-2", name: "zebra", slug: "zebra" },
          { id: "t-3", name: "moon", slug: "moon" },
          { id: "t-1", name: "apple", slug: "apple" },
        ]}
      />,
    );

    const categoryLabels = screen
      .getAllByRole("button")
      .map((button) => button.textContent?.trim() ?? "")
      .filter((text) => ["Alpha", "Bravo", "Charlie"].some((name) => text.startsWith(name)));
    expect(categoryLabels).toEqual(["Alpha", "Bravo", "Charlie"]);

    const tagLabels = screen
      .getAllByRole("button")
      .map((button) => button.textContent?.trim() ?? "")
      .filter((text) => ["#apple", "#moon", "#zebra"].includes(text));
    expect(tagLabels).toEqual(["#apple", "#moon", "#zebra"]);
  });

  it("shows the aggregate search operator hint above the keyword input", () => {
    currentSearchParams = new URLSearchParams();

    render(
      <ArchiveSearchWorkspace
        initialFilters={{ tags: [] }}
        categories={[{ id: "c-1", name: "Alpha", slug: "alpha" }]}
        tags={[{ id: "t-1", name: "apple", slug: "apple" }]}
      />,
    );

    expect(screen.getByText(/Use spaces or/i)).toBeInTheDocument();
    expect(screen.getByText(/\+, &, AND/i)).toBeInTheDocument();
  });
});
