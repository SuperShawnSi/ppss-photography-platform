import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingPill } from "@/components/shared/LoadingPill";

describe("LoadingPill", () => {
  it("renders the loading label", () => {
    render(<LoadingPill label="Loading gallery frames..." />);
    expect(screen.getByText("Loading gallery frames...")).toBeInTheDocument();
  });

  it("does not render icon ligature text that can stretch layout before font load", () => {
    render(<LoadingPill label="Loading gallery frames..." />);
    expect(screen.queryAllByText("autorenew")).toHaveLength(0);
  });
});
