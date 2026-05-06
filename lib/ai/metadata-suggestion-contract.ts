import type { ExtractedExif } from "@/types/photo";

export const AI_METADATA_CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;

export type AiMetadataConfidence = (typeof AI_METADATA_CONFIDENCE_LEVELS)[number];

export type AiMetadataSuggestionDraft = {
  title?: string;
  location?: string;
  description?: string;
  tags?: string[];
};

export type AiMetadataSuggestionContext = {
  selectedCollectionIds?: string[];
  promptMode?: "auto" | "guided";
  userPrompt?: string;
  outputLanguage?: "zh-CN" | "en";
};

export type AiMetadataSuggestionRequest = {
  image: File;
  exif?: ExtractedExif;
  draft?: AiMetadataSuggestionDraft;
  context?: AiMetadataSuggestionContext;
};

export type AiMetadataPersonCandidate = {
  id: string;
  displayName: string;
  confidence: AiMetadataConfidence;
};

export type AiMetadataSuggestions = {
  titleSuggestion: string | null;
  locationSuggestion: string | null;
  tagSuggestions: string[];
  descriptionSuggestion: string | null;
  personCandidates: AiMetadataPersonCandidate[];
  confidence: AiMetadataConfidence;
  reasoningSummary: string | null;
};

export const EMPTY_AI_METADATA_SUGGESTIONS: AiMetadataSuggestions = {
  titleSuggestion: null,
  locationSuggestion: null,
  tagSuggestions: [],
  descriptionSuggestion: null,
  personCandidates: [],
  confidence: "low",
  reasoningSummary: null,
};

export const AI_METADATA_SUGGESTION_ERROR_CODES = [
  "AI_SUGGESTION_UNAUTHORIZED",
  "AI_SUGGESTION_INVALID_PAYLOAD",
  "AI_SUGGESTION_MODEL_TIMEOUT",
  "AI_SUGGESTION_MODEL_FAILED",
  "AI_SUGGESTION_PARSE_FAILED",
  "AI_SUGGESTION_UNKNOWN_ERROR",
] as const;

export type AiMetadataSuggestionErrorCode = (typeof AI_METADATA_SUGGESTION_ERROR_CODES)[number];

export type AiMetadataSuggestionSuccessResponse = {
  ok: true;
  suggestions: AiMetadataSuggestions;
};

export type AiMetadataSuggestionErrorResponse = {
  ok: false;
  suggestions: AiMetadataSuggestions;
  error: AiMetadataSuggestionErrorCode;
};

export type AiMetadataSuggestionResponse =
  | AiMetadataSuggestionSuccessResponse
  | AiMetadataSuggestionErrorResponse;
