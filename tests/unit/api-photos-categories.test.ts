import { describe, expect, it, vi } from "vitest";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../../lib/api/categories-handler";
import {
  deletePhoto,
  getPhotoById,
  listPhotos,
  updatePhoto,
} from "../../lib/api/photos-handler";

describe("photos handler", () => {
  it("lists only published photos for public request", async () => {
    const queryPhotos = vi.fn().mockResolvedValue([{ id: "p1", is_published: true }]);

    const result = await listPhotos(
      { page: 1, pageSize: 12, publicOnly: true },
      { queryPhotos },
    );

    expect(result.status).toBe(200);
    expect(queryPhotos).toHaveBeenCalledWith({
      page: 1,
      pageSize: 12,
      categorySlug: undefined,
      publicOnly: true,
      search: undefined,
      tags: undefined,
      focalMin: undefined,
      focalMax: undefined,
      apertureMin: undefined,
      apertureMax: undefined,
      sort: undefined,
    });
  });

  it("passes aggregate filters to query dependency", async () => {
    const queryPhotos = vi.fn().mockResolvedValue([{ id: "p2", is_published: true }]);

    const result = await listPhotos(
      {
        page: 2,
        pageSize: 24,
        publicOnly: true,
        categorySlug: "tokyo",
        search: "night",
        tags: ["street", "moody"],
        focalMin: 35,
        focalMax: 85,
        apertureMin: 1.4,
        apertureMax: 4,
        sort: "newest",
      },
      { queryPhotos },
    );

    expect(result.status).toBe(200);
    expect(queryPhotos).toHaveBeenCalledWith({
      page: 2,
      pageSize: 24,
      publicOnly: true,
      categorySlug: "tokyo",
      search: "night",
      tags: ["street", "moody"],
      focalMin: 35,
      focalMax: 85,
      apertureMin: 1.4,
      apertureMax: 4,
      sort: "newest",
    });
  });

  it("returns 404 when photo does not exist", async () => {
    const result = await getPhotoById("missing", {
      queryPhotoById: vi.fn().mockResolvedValue(null),
    });

    expect(result.status).toBe(404);
  });

  it("updates photo for authenticated user", async () => {
    const patchPhoto = vi.fn().mockResolvedValue({ id: "p1" });
    const result = await updatePhoto(
      "p1",
      { title: "New Title", isPublished: true },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        patchPhoto,
      },
    );

    expect(result.status).toBe(200);
    expect(patchPhoto).toHaveBeenCalledWith("p1", { title: "New Title", isPublished: true });
  });

  it("updates photo tags for authenticated user", async () => {
    const patchPhoto = vi.fn().mockResolvedValue({ id: "p1" });
    const result = await updatePhoto(
      "p1",
      { tags: ["street", "night"] },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        patchPhoto,
      },
    );

    expect(result.status).toBe(200);
    expect(patchPhoto).toHaveBeenCalledWith("p1", { tags: ["street", "night"] });
  });

  it("deletes photo for authenticated user", async () => {
    const result = await deletePhoto("p1", {
      requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
      removePhoto: vi.fn().mockResolvedValue(true),
    });

    expect(result.status).toBe(200);
  });
});

describe("categories handler", () => {
  it("lists categories", async () => {
    const result = await listCategories({
      queryCategories: vi.fn().mockResolvedValue([{ id: "c1", slug: "street" }]),
    });

    expect(result.status).toBe(200);
  });

  it("creates category for authenticated user", async () => {
    const result = await createCategory(
      { name: "Street", slug: "street", sortOrder: 1 },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        insertCategory: vi.fn().mockResolvedValue({ id: "c1" }),
      },
    );

    expect(result.status).toBe(201);
  });

  it("updates category for authenticated user", async () => {
    const result = await updateCategory(
      "c1",
      { name: "Street 2", slug: "street-2", sortOrder: 2 },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        patchCategory: vi.fn().mockResolvedValue({ id: "c1" }),
      },
    );

    expect(result.status).toBe(200);
  });

  it("deletes category for authenticated user", async () => {
    const result = await deleteCategory("c1", {
      requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
      removeCategory: vi.fn().mockResolvedValue(true),
    });

    expect(result.status).toBe(200);
  });
});
