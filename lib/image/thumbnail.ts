import { processImageInWorker } from "./worker";

export async function generateThumbnail(file: File) {
  const result = await processImageInWorker(file);
  return new File([result.thumbnailImage], `${crypto.randomUUID()}_thumb.webp`, {
    type: "image/webp",
  });
}
