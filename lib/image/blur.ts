export async function generateBlurDataURL(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 10;
  canvas.height = 10;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to get canvas context");
  }

  ctx.drawImage(bitmap, 0, 0, 10, 10);
  return canvas.toDataURL("image/jpeg", 0.1);
}
