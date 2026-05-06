import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AppLoading from "@/app/loading";

describe("AppLoading", () => {
  it("does not render a visual loading pill to avoid double-loading layers", () => {
    render(<AppLoading />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/Loading gallery frames/i)).not.toBeInTheDocument();
  });
});
