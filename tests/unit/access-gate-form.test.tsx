import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessGateForm } from "@/components/access/AccessGateForm";

const push = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

describe("AccessGateForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows a verifying state immediately after submit", async () => {
    let resolveFetch: ((value: Response) => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );

    render(<AccessGateForm nextPath="/" initialError={null} />);

    fireEvent.change(screen.getByPlaceholderText("ENTER YOUR KEY"), {
      target: { value: "open-sesame" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /enter archive/i }).closest("form") as HTMLFormElement);

    expect(screen.getByText("Verifying key...")).toBeInTheDocument();

    resolveFetch?.(
      new Response(JSON.stringify({ ok: true, nextPath: "/" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });

  it("keeps the accepted state visible while navigation starts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, nextPath: "/" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    render(<AccessGateForm nextPath="/" initialError={null} />);

    fireEvent.change(screen.getByPlaceholderText("ENTER YOUR KEY"), {
      target: { value: "open-sesame" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /enter archive/i }).closest("form") as HTMLFormElement);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));

    await new Promise((resolve) => window.setTimeout(resolve, 800));

    expect(screen.getByText("Key accepted. Entering archive...")).toBeInTheDocument();
    expect(push).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });
});
