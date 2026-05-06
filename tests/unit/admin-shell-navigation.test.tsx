import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSidebar } from "../../components/admin/AdminSidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/upload",
}));

vi.mock("@/components/admin/AdminLogoutButton", () => ({
  AdminLogoutButton: () => <button type="button">Sign Out</button>,
}));

describe("AdminSidebar", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders a top admin navigation with the active route highlighted", () => {
    render(<AdminSidebar />);

    expect(screen.getByText("Portfolio control room")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Upload" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Sign Out" })).toBeInTheDocument();
  });
});
