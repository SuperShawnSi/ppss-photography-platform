import { processImageInWorker } from "./worker";

const AI_SUGGESTION_PREVIEW_MAX_SIZE = 1600;

export async function prepareAiSuggestionImage(file: File): Promise<File> {
  const result = await processImageInWorker(file, {
    config: {
      displayMaxSize: AI_SUGGESTION_PREVIEW_MAX_SIZE,
      thumbnailMaxSize: AI_SUGGESTION_PREVIEW_MAX_SIZE,
      watermarkText: null,
      createThumbnail: false,
      createBlur: false,
    },
  });

  return new File([result.displayImage], `${crypto.randomUUID()}.webp`, {
    type: "image/webp",
  });
}
