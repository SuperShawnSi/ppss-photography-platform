import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminLoginForm, resolveNextPath } from "../../components/admin/AdminLoginForm";

const replace = vi.fn();
const refresh = vi.fn();
const signInWithPassword = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  useSearchParams: () => new URLSearchParams("next=/admin/upload"),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signInWithPassword,
    },
  }),
}));

describe("AdminLoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("redirects to next path after successful sign in", async () => {
    signInWithPassword.mockResolvedValue({ error: null });

    render(<AdminLoginForm />);

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "secret" },
    });

    fireEvent.submit(screen.getByRole("button", { name: /sign in/i }).closest("form") as HTMLFormElement);

    await waitFor(() =>
      expect(signInWithPassword).toHaveBeenCalledWith({
        email: "admin@example.com",
        password: "secret",
      }),
    );
    expect(replace).toHaveBeenCalledWith("/admin/upload");
    expect(refresh).toHaveBeenCalled();
  });

  it("falls back to /admin for unsafe next path", () => {
    expect(resolveNextPath("https://evil.example")).toBe("/admin");
    expect(resolveNextPath("/photo/1")).toBe("/admin");
    expect(resolveNextPath(null)).toBe("/admin");
    expect(resolveNextPath("/admin/upload")).toBe("/admin/upload");
  });

  it("shows error when sign in fails", async () => {
    signInWithPassword.mockResolvedValue({ error: { message: "Invalid credentials" } });

    render(<AdminLoginForm />);

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "wrong" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /sign in/i }).closest("form") as HTMLFormElement);

    await waitFor(() => expect(screen.getByText("Invalid credentials")).toBeInTheDocument());
  });
});
