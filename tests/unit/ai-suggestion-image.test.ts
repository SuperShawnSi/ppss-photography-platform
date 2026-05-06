import { beforeEach, describe, expect, it, vi } from "vitest";
import { prepareAiSuggestionImage } from "../../lib/image/ai-preview";
import { processImageInWorker } from "../../lib/image/worker";

vi.mock("../../lib/image/worker", () => ({
  processImageInWorker: vi.fn(),
}));

describe("prepareAiSuggestionImage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a smaller watermark-free preview for AI suggestions", async () => {
    vi.mocked(processImageInWorker).mockResolvedValue({
      displayImage: new Blob(["preview"], { type: "image/webp" }),
      thumbnailImage: new Blob(["thumb"], { type: "image/webp" }),
      blurDataURL: "",
      exif: {},
      width: 1600,
      height: 1067,
      aspectRatio: 1.5,
    });

    const source = new File(["raw-image"], "frame.jpg", { type: "image/jpeg" });
    const result = await prepareAiSuggestionImage(source);

    expect(processImageInWorker).toHaveBeenCalledWith(source, {
      config: {
        displayMaxSize: 1600,
        thumbnailMaxSize: 1600,
        watermarkText: null,
        createThumbnail: false,
        createBlur: false,
      },
    });
    expect(result).toBeInstanceOf(File);
    expect(result.type).toBe("image/webp");
    expect(result.name).toMatch(/\.webp$/);
  });
});
