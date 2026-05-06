import { describe, expect, it } from "vitest";
import { categoryInputSchema } from "../../lib/validators/category";
import { photoUploadInputSchema } from "../../lib/validators/photo";

describe("photo upload schema", () => {
  it("accepts a valid payload", () => {
    const parsed = photoUploadInputSchema.parse({
      title: "Sunset Over Lake",
      categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
      isPublished: true,
      width: 3840,
      height: 2160,
      aspectRatio: 1.78,
      blurDataURL: "data:image/jpeg;base64,abc",
      iso: 640,
      aperture: "f/2.8",
      shutterSpeed: "1/250s",
      focalLength: "85mm",
      make: "Sony",
      model: "ILCE-7M4",
      lens: "FE 85mm F1.8",
      takenAt: "2026-02-22T00:00:00.000Z",
    });

    expect(parsed.title).toBe("Sunset Over Lake");
    expect(parsed.isPublished).toBe(true);
    expect(parsed.aspectRatio).toBe(1.78);
  });

  it("rejects invalid aspect ratio", () => {
    const result = photoUploadInputSchema.safeParse({
      title: "Sunset Over Lake",
      categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
      aspectRatio: 0,
      width: 1200,
      height: 800,
      blurDataURL: "data:image/jpeg;base64,abc",
    });

    expect(result.success).toBe(false);
  });

  it("rejects empty title", () => {
    const result = photoUploadInputSchema.safeParse({
      title: "",
      categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
    });

    expect(result.success).toBe(false);
  });

  it("defaults publish flag to false", () => {
    const parsed = photoUploadInputSchema.parse({
      title: "Unpublished Shot",
      categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
      width: 1200,
      height: 800,
      aspectRatio: 1.5,
      blurDataURL: "data:image/jpeg;base64,abc",
    });

    expect(parsed.isPublished).toBe(false);
  });
});

describe("category schema", () => {
  it("accepts a valid slug", () => {
    const parsed = categoryInputSchema.parse({
      name: "Street",
      slug: "street-photography",
      sortOrder: 1,
    });

    expect(parsed.slug).toBe("street-photography");
  });

  it("rejects invalid slug characters", () => {
    const result = categoryInputSchema.safeParse({
      name: "Street",
      slug: "Street Photography!",
      sortOrder: 1,
    });

    expect(result.success).toBe(false);
  });
});
