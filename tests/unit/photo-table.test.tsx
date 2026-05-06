import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoTable } from "../../components/admin/PhotoTable";

/* eslint-disable @next/next/no-img-element */
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img {...(props as JSX.IntrinsicElements["img"])} />;
  },
}));

describe("PhotoTable", () => {
  const clipboardWriteText = vi.fn(async () => {});
  const clipboardReadText = vi.fn(async () => "");

  beforeEach(() => {
    clipboardWriteText.mockReset();
    clipboardReadText.mockReset();
    clipboardReadText.mockResolvedValue("");
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: clipboardWriteText,
        readText: clipboardReadText,
      },
    });
    window.localStorage.clear();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.startsWith("/api/admin/photos")) {
          return {
            ok: true,
            json: async () => ({
              items: [
                { id: "p1", title: "Sunset", is_published: false },
                { id: "p2", title: "Sea", is_published: false },
              ],
              total: 2,
            }),
          };
        }

        return {
          ok: true,
          json: async () => ({ id: "p1" }),
        };
      }),
    );
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
    cleanup();
  });

  it("toggles publish state via api and updates row", async () => {
    render(
      <PhotoTable
        initialTotal={1}
        items={[{ id: "p1", title: "Sunset", is_published: false }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ isPublished: true }),
      }),
    );

    await waitFor(() => expect(screen.getByRole("button", { name: "Unpublish" })).toBeInTheDocument());
  });

  it("deletes photo via api and removes row", async () => {
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));

    render(
      <PhotoTable
        initialTotal={1}
        items={[{ id: "p1", title: "Sunset", is_published: false }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "DELETE",
      }),
    );

    await waitFor(() => expect(screen.getByText("No photos found.")).toBeInTheDocument());
  });

  it("edits title, location, description and tags via api", async () => {
    render(
      <PhotoTable
        categories={[{ id: "c1", name: "Street" }]}
        initialTotal={1}
        items={[
          {
            id: "p1",
            title: "Sunset",
            description: "Old desc",
            location: "Tokyo",
            category_id: "c1",
            is_published: false,
            tags: [{ id: "t1", name: "street", slug: "street" }],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Night Walk" } });
    fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Shibuya" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Neon lights" } });
    fireEvent.change(screen.getByLabelText("Tags (comma separated)"), {
      target: { value: "street, neon" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "Night Walk",
          description: "Neon lights",
          location: "Shibuya",
          collectionIds: ["c1"],
          tags: ["street", "neon"],
        }),
      }),
    );

    await waitFor(() => expect(screen.getByText("Night Walk")).toBeInTheDocument());
  });

  it("accepts mixed tag separators in edit modal", async () => {
    render(
      <PhotoTable
        categories={[{ id: "c1", name: "Street" }]}
        initialTotal={1}
        items={[
          {
            id: "p1",
            title: "Sunset",
            description: "Old desc",
            location: "Tokyo",
            category_id: "c1",
            is_published: false,
            tags: [{ id: "t1", name: "street", slug: "street" }],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Tags (comma separated)"), {
      target: { value: "street，night cinematic, portrait  moody" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "Sunset",
          description: "Old desc",
          location: "Tokyo",
          collectionIds: ["c1"],
          tags: ["street", "night", "cinematic", "portrait", "moody"],
        }),
      }),
    );
  });

  it("assigns selected photos to a collection in bulk", async () => {
    render(
      <PhotoTable
        categories={[
          { id: "c1", name: "Street" },
          { id: "c2", name: "Golden Coast" },
        ]}
        initialTotal={2}
        items={[
          { id: "p1", title: "Sunset", is_published: false },
          { id: "p2", title: "Sea", is_published: false },
        ]}
      />,
    );

    fireEvent.change(screen.getByDisplayValue("Select collection..."), { target: { value: "c2" } });
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/admin/photos?page=1&pageSize=24&excludeCollectionId=c2"));
    fireEvent.click(screen.getByLabelText("Select Sunset"));
    fireEvent.click(screen.getByLabelText("Select Sea"));
    fireEvent.click(screen.getByRole("button", { name: "Apply To Selected" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ addCollectionId: "c2" }),
      }),
    );

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p2", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ addCollectionId: "c2" }),
      }),
    );
  });

  it("saves EXIF fields from edit modal", async () => {
    render(
      <PhotoTable
        categories={[{ id: "c1", name: "Street" }]}
        initialTotal={1}
        items={[
          {
            id: "p1",
            title: "Sunset",
            description: "",
            location: "",
            category_id: "c1",
            is_published: false,
            tags: [],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Camera Make"), { target: { value: "Sony" } });
    fireEvent.change(screen.getByLabelText("Camera Model"), { target: { value: "ILCE-7M4" } });
    fireEvent.change(screen.getByLabelText("Lens"), { target: { value: "FE 50mm F1.4 GM" } });
    fireEvent.change(screen.getByLabelText("Focal Length"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Aperture"), { target: { value: "f/1.8" } });
    fireEvent.change(screen.getByLabelText("Shutter Speed"), { target: { value: "1/4000s" } });
    fireEvent.change(screen.getByLabelText("ISO"), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("Date Taken (Local)"), {
      target: { value: "2026-03-01T01:00:00" },
    });
    fireEvent.change(screen.getByLabelText("Capture Timezone"), {
      target: { value: "+00:00" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "Sunset",
          description: "",
          location: "",
          collectionIds: ["c1"],
          tags: [],
          exif: {
            make: "Sony",
            model: "ILCE-7M4",
            lens: "FE 50mm F1.4 GM",
            focalLength: "50",
            aperture: "f/1.8",
            shutterSpeed: "1/4000s",
            iso: "200",
            takenAt: "2026-03-01T01:00:00.000Z",
          },
        }),
      }),
    );
  });

  it("copies EXIF from one photo and pastes into another", async () => {
    render(
      <PhotoTable
        categories={[{ id: "c1", name: "Street" }]}
        initialTotal={2}
        items={[
          {
            id: "p1",
            title: "A",
            description: "",
            location: "",
            category_id: "c1",
            is_published: false,
            tags: [],
            collections: [{ id: "c1", name: "Street" }],
          },
          {
            id: "p2",
            title: "B",
            description: "",
            location: "",
            category_id: "c1",
            is_published: false,
            tags: [],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    fireEvent.change(screen.getByLabelText("Camera Make"), { target: { value: "Fujifilm" } });
    fireEvent.change(screen.getByLabelText("Camera Model"), { target: { value: "X-T50" } });
    fireEvent.change(screen.getByLabelText("Lens"), { target: { value: "XF 35mm F1.4" } });
    fireEvent.change(screen.getByLabelText("Focal Length"), { target: { value: "35" } });
    fireEvent.change(screen.getByLabelText("Aperture"), { target: { value: "f/2" } });
    fireEvent.change(screen.getByLabelText("Shutter Speed"), { target: { value: "1/500s" } });
    fireEvent.change(screen.getByLabelText("ISO"), { target: { value: "320" } });
    fireEvent.change(screen.getByLabelText("Date Taken (Local)"), {
      target: { value: "2026-03-02T10:20:30" },
    });
    fireEvent.change(screen.getByLabelText("Capture Timezone"), {
      target: { value: "+00:00" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Copy EXIF" }));
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Paste EXIF" }));
    await waitFor(() => expect(screen.getByLabelText("Camera Make")).toHaveValue("Fujifilm"));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p2", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "B",
          description: "",
          location: "",
          collectionIds: ["c1"],
          tags: [],
          exif: {
            make: "Fujifilm",
            model: "X-T50",
            lens: "XF 35mm F1.4",
            focalLength: "35",
            aperture: "f/2",
            shutterSpeed: "1/500s",
            iso: "320",
            takenAt: "2026-03-02T10:20:30.000Z",
          },
        }),
      }),
    );
  });

  it("copies metadata from one photo and pastes into another", async () => {
    render(
      <PhotoTable
        categories={[
          { id: "c1", name: "Street" },
          { id: "c2", name: "Travel" },
        ]}
        initialTotal={2}
        items={[
          {
            id: "p1",
            title: "First",
            description: "First desc",
            location: "Tokyo",
            category_id: "c1",
            is_published: false,
            tags: [
              { id: "t1", name: "street", slug: "street" },
              { id: "t2", name: "night", slug: "night" },
            ],
            collections: [
              { id: "c1", name: "Street" },
              { id: "c2", name: "Travel" },
            ],
          },
          {
            id: "p2",
            title: "Second",
            description: "",
            location: "",
            category_id: "c1",
            is_published: false,
            tags: [],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Copy Metadata" }));
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Paste Metadata" }));
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("First"));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p2", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "First",
          description: "First desc",
          location: "Tokyo",
          collectionIds: ["c1", "c2"],
          tags: ["street", "night"],
        }),
      }),
    );
  });

  it("copies metadata and EXIF together and pastes all fields", async () => {
    render(
      <PhotoTable
        categories={[{ id: "c1", name: "Street" }]}
        initialTotal={2}
        items={[
          {
            id: "p1",
            title: "Source",
            description: "Source desc",
            location: "Kyoto",
            category_id: "c1",
            is_published: false,
            tags: [{ id: "t1", name: "cinematic", slug: "cinematic" }],
            collections: [{ id: "c1", name: "Street" }],
          },
          {
            id: "p2",
            title: "Target",
            description: "",
            location: "",
            category_id: "c1",
            is_published: false,
            tags: [],
            collections: [{ id: "c1", name: "Street" }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    fireEvent.change(screen.getByLabelText("Camera Make"), { target: { value: "Sony" } });
    fireEvent.change(screen.getByLabelText("Camera Model"), { target: { value: "A7C2" } });
    fireEvent.change(screen.getByLabelText("Lens"), { target: { value: "FE 50mm F1.4 GM" } });
    fireEvent.change(screen.getByLabelText("Focal Length"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Aperture"), { target: { value: "f/1.8" } });
    fireEvent.change(screen.getByLabelText("Shutter Speed"), { target: { value: "1/640s" } });
    fireEvent.change(screen.getByLabelText("ISO"), { target: { value: "160" } });
    fireEvent.change(screen.getByLabelText("Date Taken (Local)"), {
      target: { value: "2026-03-02T10:20:30" },
    });
    fireEvent.change(screen.getByLabelText("Capture Timezone"), {
      target: { value: "+00:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy All" }));
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Paste All" }));
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Source"));
    await waitFor(() => expect(screen.getByLabelText("Camera Make")).toHaveValue("Sony"));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/photos/p2", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "Source",
          description: "Source desc",
          location: "Kyoto",
          collectionIds: ["c1"],
          tags: ["cinematic"],
          exif: {
            make: "Sony",
            model: "A7C2",
            lens: "FE 50mm F1.4 GM",
            focalLength: "50",
            aperture: "f/1.8",
            shutterSpeed: "1/640s",
            iso: "160",
            takenAt: "2026-03-02T10:20:30.000Z",
          },
        }),
      }),
    );
  });
});
