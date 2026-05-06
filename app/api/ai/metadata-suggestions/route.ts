import { NextResponse } from "next/server";
import { requireAdminApiUser } from "@/lib/admin-api-auth";
import {
  EMPTY_AI_METADATA_SUGGESTIONS,
  type AiMetadataSuggestionContext,
  type AiMetadataSuggestionDraft,
} from "@/lib/ai/metadata-suggestion-contract";
import { generateMetadataSuggestions } from "@/lib/ai/metadata-suggestion-service";
import type { ExtractedExif } from "@/types/photo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireAdminApiUser();
  if (!user) {
    return NextResponse.json(
      {
        ok: false,
        suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
        error: "AI_SUGGESTION_UNAUTHORIZED",
      },
      { status: 401 },
    );
  }

  try {
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File) || !image.type.startsWith("image/")) {
      return invalidPayloadResponse();
    }

    const exif = parseOptionalJsonField<ExtractedExif>(formData.get("exif"));
    const draft = parseOptionalJsonField<AiMetadataSuggestionDraft>(formData.get("draft"));
    const context = parseOptionalJsonField<AiMetadataSuggestionContext>(formData.get("context"));

    if (exif === INVALID_JSON || draft === INVALID_JSON || context === INVALID_JSON) {
      return invalidPayloadResponse();
    }

    const result = await generateMetadataSuggestions({
      image,
      exif: exif ?? undefined,
      draft: draft ?? undefined,
      context: context ?? undefined,
    });

    return NextResponse.json(result, {
      status: mapSuggestionStatus(result),
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
        error: "AI_SUGGESTION_UNKNOWN_ERROR",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

const INVALID_JSON = Symbol("INVALID_JSON");

function parseOptionalJsonField<T>(value: FormDataEntryValue | null): T | typeof INVALID_JSON | null {
  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    return INVALID_JSON;
  }

  if (!value.trim()) {
    return null;
  }

  try {
    return JSON.parse(value) as T;
  } catch {
    return INVALID_JSON;
  }
}

function invalidPayloadResponse() {
  return NextResponse.json(
    {
      ok: false,
      suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
      error: "AI_SUGGESTION_INVALID_PAYLOAD",
    },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}

function mapSuggestionStatus(
  result:
    | {
        ok: true;
      }
    | {
        ok: false;
        error: string;
      },
) {
  if (result.ok) {
    return 200;
  }

  switch (result.error) {
    case "AI_SUGGESTION_UNAUTHORIZED":
      return 401;
    case "AI_SUGGESTION_INVALID_PAYLOAD":
      return 400;
    case "AI_SUGGESTION_MODEL_TIMEOUT":
      return 504;
    case "AI_SUGGESTION_MODEL_FAILED":
    case "AI_SUGGESTION_PARSE_FAILED":
      return 502;
    default:
      return 500;
  }
}
