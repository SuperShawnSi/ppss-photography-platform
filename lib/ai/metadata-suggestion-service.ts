import {
  AI_METADATA_CONFIDENCE_LEVELS,
  AI_METADATA_SUGGESTION_ERROR_CODES,
  EMPTY_AI_METADATA_SUGGESTIONS,
  type AiMetadataConfidence,
  type AiMetadataSuggestionErrorCode,
  type AiMetadataSuggestionRequest,
  type AiMetadataSuggestionResponse,
  type AiMetadataSuggestions,
} from "@/lib/ai/metadata-suggestion-contract";
import { findPersonDictionaryMatch, getPersonDictionary, type PersonDictionaryItem } from "@/lib/ai/person-dictionary";

type RawPersonCandidate = {
  displayName?: unknown;
  confidence?: unknown;
};

type GenerateMetadataSuggestionsDeps = {
  dictionary?: PersonDictionaryItem[];
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  generateRawSuggestion?: (input: AiMetadataSuggestionRequest, dictionary: PersonDictionaryItem[]) => Promise<unknown>;
};

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

export async function generateMetadataSuggestions(
  input: AiMetadataSuggestionRequest,
  deps: GenerateMetadataSuggestionsDeps = {},
): Promise<AiMetadataSuggestionResponse> {
  const dictionary = deps.dictionary ?? getPersonDictionary(deps.env);

  try {
    const rawSuggestion = deps.generateRawSuggestion
      ? await deps.generateRawSuggestion(input, dictionary)
      : await generateRawSuggestionWithGemini(input, dictionary, deps);

    const normalized = normalizeRawSuggestion(rawSuggestion, dictionary, input.context?.outputLanguage);
    if (!normalized) {
      return {
        ok: false,
        suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
        error: "AI_SUGGESTION_PARSE_FAILED",
      };
    }

    return {
      ok: true,
      suggestions: normalized,
    };
  } catch (error) {
    return {
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: mapSuggestionError(error),
    };
  }
}

async function generateRawSuggestionWithGemini(
  input: AiMetadataSuggestionRequest,
  dictionary: PersonDictionaryItem[],
  deps: GenerateMetadataSuggestionsDeps,
): Promise<unknown> {
  const env = deps.env ?? process.env;
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing");
  }

  const model = normalizeGeminiModel(env.AI_METADATA_MODEL?.trim()) || DEFAULT_GEMINI_MODEL;
  const imageBase64 = Buffer.from(await input.image.arrayBuffer()).toString("base64");
  const fetchImpl = deps.fetchImpl ?? fetch;

  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text:
              "You are a metadata assistant for a photography archive. Return JSON only. Follow the given schema exactly. Never invent people outside the allowed dictionary.",
          },
        ],
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: buildUserPrompt(input, dictionary),
            },
            {
              inline_data: {
                mime_type: input.image.type || "image/jpeg",
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "object",
          properties: {
            titleSuggestion: { type: "string" },
            locationSuggestion: { type: "string" },
            tagSuggestions: {
              type: "array",
              items: { type: "string" },
            },
            descriptionSuggestion: { type: "string" },
            personCandidates: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  displayName: { type: "string" },
                  confidence: {
                    type: "string",
                    enum: [...AI_METADATA_CONFIDENCE_LEVELS],
                  },
                },
                required: ["displayName", "confidence"],
              },
            },
            confidence: {
              type: "string",
              enum: [...AI_METADATA_CONFIDENCE_LEVELS],
            },
            reasoningSummary: { type: "string" },
          },
          required: [
            "titleSuggestion",
            "locationSuggestion",
            "tagSuggestions",
            "descriptionSuggestion",
            "personCandidates",
            "confidence",
            "reasoningSummary",
          ],
        },
      },
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    if (response.status === 408 || response.status === 429 || response.status === 504) {
      throw new Error("provider timeout");
    }
    throw new Error(`provider failed: ${response.status}`);
  }

  const payload = (await response.json()) as Record<string, unknown>;
  const outputText = extractGeminiText(payload);
  if (!outputText) {
    throw new Error("provider parse failed");
  }

  try {
    return JSON.parse(outputText);
  } catch {
    throw new Error("provider parse failed");
  }
}

function normalizeGeminiModel(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase().replace(/\s+/g, "-");
  return normalized || null;
}

function extractGeminiText(payload: Record<string, unknown>): string | null {
  const candidates = payload.candidates;
  if (!Array.isArray(candidates)) {
    return null;
  }

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const content = (candidate as { content?: unknown }).content;
    if (!content || typeof content !== "object") continue;
    const parts = (content as { parts?: unknown }).parts;
    if (!Array.isArray(parts)) continue;

    for (const part of parts) {
      if (!part || typeof part !== "object") continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === "string" && text.trim()) {
        return text;
      }
    }
  }

  return null;
}

function buildUserPrompt(input: AiMetadataSuggestionRequest, dictionary: PersonDictionaryItem[]): string {
  const promptMode = input.context?.promptMode === "guided" ? "guided" : "auto";
  const outputLanguage = input.context?.outputLanguage === "zh-CN" ? "zh-CN" : "en";
  const userPrompt = promptMode === "guided" ? input.context?.userPrompt?.trim() ?? "" : "";
  const dictionarySummary = dictionary
    .filter((item) => item.isActive)
    .map((item) => `${item.displayName}${item.aliases.length ? ` (aliases: ${item.aliases.join(", ")})` : ""}`)
    .join("; ");

  const lines = [
    "Generate structured metadata suggestions for the provided archive photo.",
    "Return only the JSON schema fields requested by the system.",
    "Use concise title and description language.",
    "Tags must support archive search and organization.",
    "Generate a location suggestion when the image or context provides enough evidence.",
    "Prefer the most specific plausible place name the evidence supports.",
    "If the evidence is weak, return a broader location instead of inventing an exact address.",
    `Prompt mode: ${promptMode}`,
    `Output language: ${outputLanguage}`,
    `Draft title: ${input.draft?.title ?? ""}`,
    `Draft location: ${input.draft?.location ?? ""}`,
    `Draft description: ${input.draft?.description ?? ""}`,
    `Draft tags: ${(input.draft?.tags ?? []).join(", ")}`,
    `Selected collections: ${(input.context?.selectedCollectionIds ?? []).join(", ")}`,
    `EXIF: ${JSON.stringify(input.exif ?? {})}`,
    `Allowed people dictionary: ${dictionarySummary || "none"}`,
  ];

  if (promptMode === "guided" && userPrompt) {
    lines.push("Treat the user guidance as strong contextual evidence for narrowing the result.");
    lines.push(`User guidance: ${userPrompt}`);
  }

  if (outputLanguage === "zh-CN") {
    lines.push("Return locationSuggestion in this exact format: 地名，国家口语短名.");
    lines.push("Examples: 洛阳，中国 ; 悉尼，澳洲 ; 黄金海岸冲浪者天堂，澳洲.");
    lines.push("Write the title, location, tags, and description in Simplified Chinese.");
  } else {
    lines.push("Return locationSuggestion in this exact format: Place, Country.");
    lines.push("Examples: Luoyang, China ; Sydney, Australia ; Surfers Paradise, Australia.");
    lines.push("Write the title, location, tags, and description in English.");
  }

  return lines.join("\n");
}

function normalizeRawSuggestion(
  raw: unknown,
  dictionary: PersonDictionaryItem[],
  outputLanguage: "zh-CN" | "en" | undefined,
): AiMetadataSuggestions | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const candidate = raw as Record<string, unknown>;

  return {
    titleSuggestion: normalizeNullableString(candidate.titleSuggestion, 120),
    locationSuggestion: normalizeLocationSuggestion(candidate.locationSuggestion, outputLanguage),
    tagSuggestions: normalizeTags(candidate.tagSuggestions),
    descriptionSuggestion: normalizeNullableString(candidate.descriptionSuggestion, 600),
    personCandidates: normalizePersonCandidates(candidate.personCandidates, dictionary),
    confidence: normalizeConfidence(candidate.confidence),
    reasoningSummary: normalizeNullableString(candidate.reasoningSummary, 280),
  };
}

function normalizeNullableString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.slice(0, maxLength);
}

function normalizeLocationSuggestion(
  value: unknown,
  outputLanguage: "zh-CN" | "en" | undefined,
): string | null {
  const normalized = normalizeNullableString(value, 120);
  if (!normalized) {
    return null;
  }

  const collapsed = normalized.replace(/[，､﹐﹑]/g, ",").replace(/\s*,\s*/g, ",").replace(/\s+/g, " ").trim();
  const parts = collapsed.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) {
    return collapsed;
  }

  const country = parts.pop();
  const place = parts.join(outputLanguage === "zh-CN" ? "，" : ", ");
  const normalizedCountry =
    outputLanguage === "zh-CN" ? normalizeChineseCountryShortName(country) : normalizeEnglishCountryName(country);

  return outputLanguage === "zh-CN" ? `${place}，${normalizedCountry}` : `${place}, ${normalizedCountry}`;
}

function normalizeChineseCountryShortName(value: string | undefined): string {
  const normalized = (value ?? "").trim().toLowerCase();
  const countryMap: Record<string, string> = {
    australia: "澳洲",
    "commonwealth of australia": "澳洲",
    澳大利亚: "澳洲",
    澳洲: "澳洲",
    china: "中国",
    中国: "中国",
    japan: "日本",
    日本: "日本",
    uk: "英国",
    "united kingdom": "英国",
    britain: "英国",
    英国: "英国",
    usa: "美国",
    us: "美国",
    "united states": "美国",
    america: "美国",
    美国: "美国",
  };

  return countryMap[normalized] ?? (value?.trim() || "");
}

function normalizeEnglishCountryName(value: string | undefined): string {
  const normalized = (value ?? "").trim().toLowerCase();
  const countryMap: Record<string, string> = {
    australia: "Australia",
    澳大利亚: "Australia",
    澳洲: "Australia",
    china: "China",
    中国: "China",
    japan: "Japan",
    日本: "Japan",
    uk: "United Kingdom",
    "united kingdom": "United Kingdom",
    britain: "United Kingdom",
    英国: "United Kingdom",
    usa: "United States",
    us: "United States",
    "united states": "United States",
    america: "United States",
    美国: "United States",
  };

  return countryMap[normalized] ?? (value?.trim() || "");
}

function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const next = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const normalized = item.trim().toLowerCase();
    if (!normalized) continue;
    next.add(normalized.slice(0, 40));
  }

  return [...next];
}

function normalizePersonCandidates(value: unknown, dictionary: PersonDictionaryItem[]) {
  if (!Array.isArray(value)) {
    return [];
  }

  const next = new Map<string, { id: string; displayName: string; confidence: AiMetadataConfidence }>();
  for (const item of value as RawPersonCandidate[]) {
    if (!item || typeof item !== "object") continue;
    if (typeof item.displayName !== "string") continue;

    const match = findPersonDictionaryMatch(item.displayName, dictionary);
    if (!match) continue;

    next.set(match.id, {
      id: match.id,
      displayName: match.displayName,
      confidence: normalizeConfidence(item.confidence),
    });
  }

  return [...next.values()];
}

function normalizeConfidence(value: unknown): AiMetadataConfidence {
  return AI_METADATA_CONFIDENCE_LEVELS.includes(value as AiMetadataConfidence) ? (value as AiMetadataConfidence) : "low";
}

function mapSuggestionError(error: unknown): AiMetadataSuggestionErrorCode {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("timeout") || message.includes("abort")) {
    return "AI_SUGGESTION_MODEL_TIMEOUT";
  }

  if (message.includes("parse")) {
    return "AI_SUGGESTION_PARSE_FAILED";
  }

  if (AI_METADATA_SUGGESTION_ERROR_CODES.includes(message as AiMetadataSuggestionErrorCode)) {
    return message as AiMetadataSuggestionErrorCode;
  }

  return "AI_SUGGESTION_MODEL_FAILED";
}
