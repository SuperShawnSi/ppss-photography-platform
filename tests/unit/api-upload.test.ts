import { describe, expect, it, vi } from "vitest";
import { handleUpload } from "../../lib/api/upload-handler";

describe("handleUpload", () => {
  it("returns 401 for unauthenticated user", async () => {
    const result = await handleUpload(
      {
        title: "x",
        categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
        originalImage: new File(["x"], "a.webp", { type: "image/webp" }),
        thumbnailImage: new File(["y"], "a_thumb.webp", { type: "image/webp" }),
      },
      {
        requireAuth: vi.fn().mockResolvedValue(null),
        uploadImage: vi.fn(),
        uploadThumbnail: vi.fn(),
        insertPhoto: vi.fn(),
      },
    );

    expect(result.status).toBe(401);
  });

  it("returns 400 for invalid payload", async () => {
    const result = await handleUpload(
      {
        title: "",
        categoryId: "bad",
        originalImage: new File(["x"], "a.webp", { type: "image/webp" }),
        thumbnailImage: new File(["y"], "a_thumb.webp", { type: "image/webp" }),
      },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        uploadImage: vi.fn(),
        uploadThumbnail: vi.fn(),
        insertPhoto: vi.fn(),
      },
    );

    expect(result.status).toBe(400);
  });

  it("returns 201 on success", async () => {
    const insertPhoto = vi.fn().mockResolvedValue({ id: "p1" });
    const uploadImage = vi.fn().mockResolvedValue({ key: "photos/p1.webp" });
    const uploadThumbnail = vi.fn().mockResolvedValue({ key: "thumbnails/p1_thumb.webp" });
    const result = await handleUpload(
      {
        title: "Sunset",
        categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
        originalImage: new File(["x"], "a.webp", { type: "image/webp" }),
        thumbnailImage: new File(["y"], "a_thumb.webp", { type: "image/webp" }),
        blurDataURL: "data:image/jpeg;base64,abc",
        width: 3840,
        height: 2160,
        aspectRatio: 1.78,
        exif: {
          make: "Sony",
          model: "ILCE-7M4",
          iso: 800,
          takenAt: "2026-02-22T00:00:00.000Z",
        },
        photoDir: "/photos/",
        thumbnailDir: "/thumbnails/",
      },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        uploadImage,
        uploadThumbnail,
        insertPhoto,
      },
    );

    expect(result.status).toBe(201);
    expect(result.data.id).toBe("p1");
    expect(insertPhoto).toHaveBeenCalledWith(
      expect.objectContaining({
        r2Key: expect.stringMatching(/^photos\/.+\.webp$/),
        thumbnailKey: expect.stringMatching(/^thumbnails\/.+_thumb\.webp$/),
        blurDataURL: "data:image/jpeg;base64,abc",
        width: 3840,
        height: 2160,
        aspectRatio: 1.78,
        make: "Sony",
        model: "ILCE-7M4",
        iso: 800,
      }),
    );
    expect(uploadImage).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringMatching(/^photos\/.+\.webp$/),
      }),
    );
    expect(uploadThumbnail).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringMatching(/^thumbnails\/.+_thumb\.webp$/),
      }),
    );
  });

  it("sanitizes noisy EXIF payload instead of failing validation", async () => {
    const insertPhoto = vi.fn().mockResolvedValue({ id: "p2" });
    const result = await handleUpload(
      {
        title: "Noisy Exif",
        categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
        originalImage: new File(["x"], "b.jpeg", { type: "image/jpeg" }),
        thumbnailImage: new File(["y"], "b_thumb.jpeg", { type: "image/jpeg" }),
        blurDataURL: "data:image/jpeg;base64,abc",
        width: 3000,
        height: 2000,
        aspectRatio: 1.5,
        exif: {
          make: "A".repeat(180),
          model: "B".repeat(180),
          lens: "C".repeat(180),
          focalLength: "123456789012345678901234567890",
          aperture: "f/2.7999999523162842",
          shutterSpeed: "1/12345678901234567890s",
          iso: 399.8,
          takenAt: "not-a-date",
        },
      },
      {
        requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
        uploadImage: vi.fn().mockResolvedValue({ key: "photos/p2.webp" }),
        uploadThumbnail: vi.fn().mockResolvedValue({ key: "thumbnails/p2_thumb.webp" }),
        insertPhoto,
      },
    );

    expect(result.status).toBe(201);
    expect(insertPhoto).toHaveBeenCalledWith(
      expect.objectContaining({
        make: "A".repeat(100),
        model: "B".repeat(100),
        lens: "C".repeat(100),
        focalLength: "12345678901234567890",
        aperture: "f/2.799999",
        shutterSpeed: "1/123456789012345678",
        iso: 400,
        takenAt: undefined,
      }),
    );
  });
});
