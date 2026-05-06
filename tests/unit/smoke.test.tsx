import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Navbar } from "../../components/layout/Navbar";

describe("home smoke", () => {
  it("renders navigation links", () => {
    render(<Navbar />);
    expect(screen.getByRole("link", { name: /Portfolio/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Archive/i })).toBeInTheDocument();
  });
});
