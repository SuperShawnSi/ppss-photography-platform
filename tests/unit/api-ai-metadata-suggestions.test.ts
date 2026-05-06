import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_AI_METADATA_SUGGESTIONS } from "../../lib/ai/metadata-suggestion-contract";

const requireAdminApiUserMock = vi.fn();
const generateMetadataSuggestionsMock = vi.fn();

vi.mock("@/lib/admin-api-auth", () => ({
  requireAdminApiUser: requireAdminApiUserMock,
}));

vi.mock("@/lib/ai/metadata-suggestion-service", () => ({
  generateMetadataSuggestions: generateMetadataSuggestionsMock,
}));

function createFormDataRequest(formData: FormData) {
  return {
    formData: async () => formData,
  } as unknown as Request;
}

describe("POST /api/ai/metadata-suggestions", () => {
  beforeEach(() => {
    requireAdminApiUserMock.mockReset();
    generateMetadataSuggestionsMock.mockReset();
  });

  it("returns unauthorized when the admin session is missing", async () => {
    requireAdminApiUserMock.mockResolvedValue(null);

    const { POST } = await import("../../app/api/ai/metadata-suggestions/route");
    const formData = new FormData();
    formData.set("image", new File(["image"], "frame.jpg", { type: "image/jpeg" }));

    const response = await POST(createFormDataRequest(formData));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_UNAUTHORIZED",
    });
    expect(generateMetadataSuggestionsMock).not.toHaveBeenCalled();
  });

  it("returns invalid payload when image is missing", async () => {
    requireAdminApiUserMock.mockResolvedValue({ id: "admin-1" });

    const { POST } = await import("../../app/api/ai/metadata-suggestions/route");
    const response = await POST(createFormDataRequest(new FormData()));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_INVALID_PAYLOAD",
    });
    expect(generateMetadataSuggestionsMock).not.toHaveBeenCalled();
  });

  it("parses multipart payload and forwards a normalized request to the service", async () => {
    requireAdminApiUserMock.mockResolvedValue({ id: "admin-1" });
    generateMetadataSuggestionsMock.mockResolvedValue({
      ok: true,
      suggestions: {
        titleSuggestion: "Rainy Crossing",
        locationSuggestion: "Kyoto, Japan",
        tagSuggestions: ["street", "rain"],
        descriptionSuggestion: "A quiet crossing.",
        personCandidates: [],
        confidence: "medium",
        reasoningSummary: "Rain and umbrellas are visible.",
      },
    });

    const { POST } = await import("../../app/api/ai/metadata-suggestions/route");
    const formData = new FormData();
    const image = new File(["image"], "frame.jpg", { type: "image/jpeg" });
    formData.set("image", image);
    formData.set("exif", JSON.stringify({ iso: 800, model: "X100V" }));
    formData.set(
      "draft",
      JSON.stringify({
        title: "Kyoto night",
        location: "Kyoto",
        description: "Rainy walk",
        tags: ["night", "street"],
      }),
    );
    formData.set(
      "context",
      JSON.stringify({
        selectedCollectionIds: ["c1", "c2"],
        promptMode: "guided",
        userPrompt: "我在黄金海岸拍了这张照片",
        outputLanguage: "zh-CN",
      }),
    );

    const response = await POST(createFormDataRequest(formData));
    expect(response.status).toBe(200);
    expect(generateMetadataSuggestionsMock).toHaveBeenCalledTimes(1);
    expect(generateMetadataSuggestionsMock.mock.calls[0]?.[0]).toEqual({
      image,
      exif: { iso: 800, model: "X100V" },
      draft: {
        title: "Kyoto night",
        location: "Kyoto",
        description: "Rainy walk",
        tags: ["night", "street"],
      },
      context: {
        selectedCollectionIds: ["c1", "c2"],
        promptMode: "guided",
        userPrompt: "我在黄金海岸拍了这张照片",
        outputLanguage: "zh-CN",
      },
    });
    await expect(response.json()).resolves.toEqual({
      ok: true,
      suggestions: {
        titleSuggestion: "Rainy Crossing",
        locationSuggestion: "Kyoto, Japan",
        tagSuggestions: ["street", "rain"],
        descriptionSuggestion: "A quiet crossing.",
        personCandidates: [],
        confidence: "medium",
        reasoningSummary: "Rain and umbrellas are visible.",
      },
    });
  });

  it("treats malformed json fields as invalid payload", async () => {
    requireAdminApiUserMock.mockResolvedValue({ id: "admin-1" });

    const { POST } = await import("../../app/api/ai/metadata-suggestions/route");
    const formData = new FormData();
    formData.set("image", new File(["image"], "frame.jpg", { type: "image/jpeg" }));
    formData.set("draft", "{invalid");

    const response = await POST(createFormDataRequest(formData));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_INVALID_PAYLOAD",
    });
    expect(generateMetadataSuggestionsMock).not.toHaveBeenCalled();
  });
});
