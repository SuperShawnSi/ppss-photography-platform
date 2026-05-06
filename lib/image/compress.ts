import { processImageInWorker } from "./worker";

export async function compressToWebp(file: File) {
  const result = await processImageInWorker(file);
  return new File([result.displayImage], `${crypto.randomUUID()}.webp`, {
    type: "image/webp",
  });
}
