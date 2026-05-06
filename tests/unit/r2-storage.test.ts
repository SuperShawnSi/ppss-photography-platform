import { describe, expect, it, vi } from "vitest";
import {
  buildPhotoObjectKey,
  buildThumbnailObjectKey,
  createR2Storage,
} from "../../lib/r2/storage";

describe("r2 key builders", () => {
  it("builds photo key", () => {
    expect(buildPhotoObjectKey("abc")).toBe("photos/abc.webp");
  });

  it("builds thumbnail key", () => {
    expect(buildThumbnailObjectKey("abc")).toBe("thumbnails/abc_thumb.webp");
  });
});

describe("r2 storage service", () => {
  it("uploads an object and returns URL", async () => {
    const send = vi.fn().mockResolvedValue({});
    const storage = createR2Storage({ send } as never, {
      bucket: "portfolio",
      publicDomain: "cdn.example.com",
    });

    const result = await storage.uploadBuffer({
      key: "photos/p1.webp",
      body: Buffer.from("bytes"),
      contentType: "image/webp",
    });

    expect(send).toHaveBeenCalledOnce();
    expect(result.url).toBe("https://cdn.example.com/photos/p1.webp");
  });

  it("deletes object", async () => {
    const send = vi.fn().mockResolvedValue({});
    const storage = createR2Storage({ send } as never, {
      bucket: "portfolio",
      publicDomain: "cdn.example.com",
    });

    await storage.deleteObject("photos/p1.webp");
    expect(send).toHaveBeenCalledOnce();
  });
});
