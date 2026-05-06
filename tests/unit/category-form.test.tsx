import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CategoryForm } from "../../components/admin/CategoryForm";

describe("CategoryForm", () => {
  afterEach(() => {
    cleanup();
  });

  it("submits validated payload", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "c1" });

    render(<CategoryForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: "Street" } });

    const button = screen.getByRole("button", { name: /create collection/i });
    fireEvent.submit(button.closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      name: "Street",
    });
  });
});
