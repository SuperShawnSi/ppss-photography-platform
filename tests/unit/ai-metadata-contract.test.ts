import { describe, expect, it } from "vitest";
import {
  EMPTY_AI_METADATA_SUGGESTIONS,
  type AiMetadataSuggestionErrorCode,
  type AiMetadataSuggestionResponse,
} from "../../lib/ai/metadata-suggestion-contract";

describe("AI metadata suggestion contract", () => {
  it("provides a stable empty fallback suggestion shape", () => {
    expect(EMPTY_AI_METADATA_SUGGESTIONS).toEqual({
      titleSuggestion: null,
      locationSuggestion: null,
      tagSuggestions: [],
      descriptionSuggestion: null,
      personCandidates: [],
      confidence: "low",
      reasoningSummary: null,
    });
  });

  it("supports a successful structured response", () => {
    const response: AiMetadataSuggestionResponse = {
      ok: true,
      suggestions: {
        titleSuggestion: "Rainy Crossing",
        locationSuggestion: "黄金海岸冲浪者天堂海滩",
        tagSuggestions: ["street", "rain", "tokyo"],
        descriptionSuggestion: "A quiet street crossing under evening rain.",
        personCandidates: [
          {
            id: "person-1",
            displayName: "Aki Tanaka",
            confidence: "medium",
          },
        ],
        confidence: "medium",
        reasoningSummary: "Urban rain and umbrellas suggest a street scene.",
      },
    };

    expect(response.ok).toBe(true);
    expect(response.suggestions.personCandidates[0]).toEqual({
      id: "person-1",
      displayName: "Aki Tanaka",
      confidence: "medium",
    });
  });

  it("supports a failure response that still carries a stable suggestion shape", () => {
    const error: AiMetadataSuggestionErrorCode = "AI_SUGGESTION_MODEL_TIMEOUT";
    const response: AiMetadataSuggestionResponse = {
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error,
    };

    expect(response).toEqual({
      ok: false,
      suggestions: {
        titleSuggestion: null,
        locationSuggestion: null,
        tagSuggestions: [],
        descriptionSuggestion: null,
        personCandidates: [],
        confidence: "low",
        reasoningSummary: null,
      },
      error: "AI_SUGGESTION_MODEL_TIMEOUT",
    });
  });

  it("supports guided prompt context and output language on the request shape", () => {
    const request = {
      image: new File(["image"], "frame.jpg", { type: "image/jpeg" }),
      context: {
        promptMode: "guided" as const,
        userPrompt: "我在黄金海岸拍了这张照片",
        outputLanguage: "zh-CN" as const,
      },
    };

    expect(request.context.promptMode).toBe("guided");
    expect(request.context.userPrompt).toContain("黄金海岸");
    expect(request.context.outputLanguage).toBe("zh-CN");
  });
});
