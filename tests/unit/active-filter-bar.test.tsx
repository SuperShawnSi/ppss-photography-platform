import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActiveFilterBar } from "@/components/gallery/ActiveFilterBar";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/components/gallery/ResultSortControl", () => ({
  ResultSortControl: () => <div>SortControl</div>,
}));

describe("ActiveFilterBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("uses neutral wording when no filters are active", () => {
    render(
      <ActiveFilterBar
        filters={{ tags: [] }}
        summaryText="All published frames"
      />,
    );

    expect(screen.getByText("Archive View")).toBeInTheDocument();
    expect(screen.getByText("All published frames")).toBeInTheDocument();
  });

  it("keeps active-filter wording when filters are applied", () => {
    render(
      <ActiveFilterBar
        filters={{ q: "night", tags: [] }}
        summaryText="Filtered results"
      />,
    );

    expect(screen.getByText("Active Filter")).toBeInTheDocument();
    expect(screen.getByText("Filtered results")).toBeInTheDocument();
  });
});
