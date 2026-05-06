import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkImageProcessingSupport,
  extractExif,
  generateBlurDataURL,
} from "../../lib/image";

vi.mock("exifr", () => ({
  parse: vi.fn(),
}));

describe("image utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps exif fields", async () => {
    const { parse } = await import("exifr");
    vi.mocked(parse).mockResolvedValue({
      Make: "Sony",
      Model: "ILCE-7M4",
      LensModel: "FE 85mm F1.8",
      FocalLength: "85mm",
      FNumber: 1.8,
      ExposureTime: "1/500",
      ISO: 3200,
      DateTimeOriginal: new Date("2026-02-22T00:00:00.000Z"),
    });

    const output = await extractExif(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    expect(output.make).toBe("Sony");
    expect(output.aperture).toBe("f/1.8");
  });

  it("generates blur data url", async () => {
    const drawImage = vi.fn();
    const toDataURL = vi.fn().mockReturnValue("data:image/jpeg;base64,abc");
    const getContext = vi.fn().mockReturnValue({ drawImage });
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({}));
    vi.stubGlobal("document", {
      createElement: vi.fn().mockReturnValue({
        width: 0,
        height: 0,
        getContext,
        toDataURL,
      }),
    });

    const output = await generateBlurDataURL(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    expect(output).toBe("data:image/jpeg;base64,abc");
  });

  it("reports unsupported if Worker is unavailable", () => {
    vi.stubGlobal("Worker", undefined);

    const result = checkImageProcessingSupport();
    expect(result.supported).toBe(false);
  });
});
