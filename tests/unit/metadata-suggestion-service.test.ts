import { describe, expect, it, vi } from "vitest";
import { EMPTY_AI_METADATA_SUGGESTIONS, type AiMetadataSuggestionRequest } from "../../lib/ai/metadata-suggestion-contract";
import { generateMetadataSuggestions } from "../../lib/ai/metadata-suggestion-service";
import type { PersonDictionaryItem } from "../../lib/ai/person-dictionary";

const request = {
  image: new File(["image"], "frame.jpg", { type: "image/jpeg" }),
  draft: {
    title: " Kyoto alley  ",
    tags: ["night", "street"],
  },
} satisfies AiMetadataSuggestionRequest;

const dictionary: PersonDictionaryItem[] = [
  {
    id: "person-akari",
    displayName: "Akari Sato",
    aliases: ["akari", "sato akari"],
    isActive: true,
  },
  {
    id: "person-ren",
    displayName: "Ren Ito",
    aliases: ["ren"],
    isActive: false,
  },
];

describe("generateMetadataSuggestions", () => {
  it("normalizes the raw model output and constrains people by dictionary", async () => {
    const result = await generateMetadataSuggestions(request, {
      dictionary,
      generateRawSuggestion: async () => ({
        titleSuggestion: "  Rainy Crossing  ",
        locationSuggestion: "  Surfers Paradise, Gold Coast  ",
        tagSuggestions: ["Street", " street ", "Rain", "", "TOKYO"],
        descriptionSuggestion: "  A quiet street crossing with umbrellas.  ",
        personCandidates: [
          { displayName: "Akari Sato", confidence: "high" },
          { displayName: "Unknown Person", confidence: "medium" },
          { displayName: "Ren Ito", confidence: "high" },
        ],
        confidence: "medium",
        reasoningSummary: "  Umbrellas and wet roads suggest a rainy street scene.  ",
      }),
    });

    expect(result).toEqual({
      ok: true,
      suggestions: {
        titleSuggestion: "Rainy Crossing",
        locationSuggestion: "Surfers Paradise, Gold Coast",
        tagSuggestions: ["street", "rain", "tokyo"],
        descriptionSuggestion: "A quiet street crossing with umbrellas.",
        personCandidates: [
          {
            id: "person-akari",
            displayName: "Akari Sato",
            confidence: "high",
          },
        ],
        confidence: "medium",
        reasoningSummary: "Umbrellas and wet roads suggest a rainy street scene.",
      },
    });
  });

  it("returns a stable parse failure response when the model output is invalid", async () => {
    const result = await generateMetadataSuggestions(request, {
      dictionary,
      generateRawSuggestion: async () => "not-json-like",
    });

    expect(result).toEqual({
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_PARSE_FAILED",
    });
  });

  it("maps timeout-like failures to a timeout error", async () => {
    const result = await generateMetadataSuggestions(request, {
      dictionary,
      generateRawSuggestion: async () => {
        throw new Error("Request timeout while waiting for provider");
      },
    });

    expect(result).toEqual({
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_MODEL_TIMEOUT",
    });
  });

  it("includes guided prompt and output language instructions in the Gemini request", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        contents: Array<{ parts: Array<{ text?: string }> }>;
      };
      const promptText = body.contents[0]?.parts[0]?.text ?? "";

      expect(promptText).toContain("Prompt mode: guided");
      expect(promptText).toContain("User guidance: 我在黄金海岸拍了这张照片");
      expect(promptText).toContain("Output language: zh-CN");
      expect(promptText).toContain("地名，国家口语短名");

      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      titleSuggestion: "黄金海岸浪涌",
                      locationSuggestion: "澳大利亚昆士兰黄金海岸冲浪者天堂",
                      tagSuggestions: ["黄金海岸", "冲浪者天堂", "海滩"],
                      descriptionSuggestion: "黄金海岸冲浪者天堂海滩的海浪与天际线。",
                      personCandidates: [],
                      confidence: "high",
                      reasoningSummary: "guided prompt",
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as Response;
    });

    const result = await generateMetadataSuggestions(
      {
        ...request,
        context: {
          promptMode: "guided",
          userPrompt: "我在黄金海岸拍了这张照片",
          outputLanguage: "zh-CN",
        },
      },
      {
        dictionary,
        env: { GEMINI_API_KEY: "test-key", AI_METADATA_MODEL: "gemini-2.5-flash-lite" },
        fetchImpl,
      },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      suggestions: {
        titleSuggestion: "黄金海岸浪涌",
        locationSuggestion: "澳大利亚昆士兰黄金海岸冲浪者天堂",
        tagSuggestions: ["黄金海岸", "冲浪者天堂", "海滩"],
        descriptionSuggestion: "黄金海岸冲浪者天堂海滩的海浪与天际线。",
        personCandidates: [],
        confidence: "high",
        reasoningSummary: "guided prompt",
      },
    });
  });

  it("does not include user guidance when prompt mode is auto", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        contents: Array<{ parts: Array<{ text?: string }> }>;
      };
      const promptText = body.contents[0]?.parts[0]?.text ?? "";

      expect(promptText).toContain("Prompt mode: auto");
      expect(promptText).not.toContain("User guidance:");

      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      titleSuggestion: "Rainy Crossing",
                      locationSuggestion: null,
                      tagSuggestions: [],
                      descriptionSuggestion: null,
                      personCandidates: [],
                      confidence: "low",
                      reasoningSummary: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as Response;
    });

    await generateMetadataSuggestions(
      {
        ...request,
        context: {
          promptMode: "auto",
          userPrompt: "我在黄金海岸拍了这张照片",
          outputLanguage: "en",
        },
      },
      {
        dictionary,
        env: { GEMINI_API_KEY: "test-key", AI_METADATA_MODEL: "gemini-2.5-flash-lite" },
        fetchImpl,
      },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("normalizes chinese location suggestions into place plus colloquial country", async () => {
    const result = await generateMetadataSuggestions(
      {
        ...request,
        context: {
          outputLanguage: "zh-CN",
        },
      },
      {
        dictionary,
        generateRawSuggestion: async () => ({
          titleSuggestion: "海岸浪涌",
          locationSuggestion: "  黄金海岸冲浪者天堂 , 澳大利亚 ",
          tagSuggestions: [],
          descriptionSuggestion: null,
          personCandidates: [],
          confidence: "medium",
          reasoningSummary: null,
        }),
      },
    );

    expect(result).toEqual({
      ok: true,
      suggestions: {
        titleSuggestion: "海岸浪涌",
        locationSuggestion: "黄金海岸冲浪者天堂，澳洲",
        tagSuggestions: [],
        descriptionSuggestion: null,
        personCandidates: [],
        confidence: "medium",
        reasoningSummary: null,
      },
    });
  });

  it("normalizes english location suggestions into place plus country", async () => {
    const result = await generateMetadataSuggestions(
      {
        ...request,
        context: {
          outputLanguage: "en",
        },
      },
      {
        dictionary,
        generateRawSuggestion: async () => ({
          titleSuggestion: "Coastal Light",
          locationSuggestion: "  Surfers Paradise ， Australia  ",
          tagSuggestions: [],
          descriptionSuggestion: null,
          personCandidates: [],
          confidence: "medium",
          reasoningSummary: null,
        }),
      },
    );

    expect(result).toEqual({
      ok: true,
      suggestions: {
        titleSuggestion: "Coastal Light",
        locationSuggestion: "Surfers Paradise, Australia",
        tagSuggestions: [],
        descriptionSuggestion: null,
        personCandidates: [],
        confidence: "medium",
        reasoningSummary: null,
      },
    });
  });
});
