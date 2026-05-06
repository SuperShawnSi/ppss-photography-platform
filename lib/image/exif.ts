import { parse } from "exifr";
import type { ExtractedExif } from "@/types/photo";

export async function extractExif(file: File): Promise<ExtractedExif> {
  const data = await parse(file).catch(() => null);

  if (!data || typeof data !== "object") {
    return {};
  }

  const exif = data as Record<string, unknown>;
  const fNumber = exif.FNumber;

  return {
    make: typeof exif.Make === "string" ? exif.Make : undefined,
    model: typeof exif.Model === "string" ? exif.Model : undefined,
    lens: typeof exif.LensModel === "string" ? exif.LensModel : undefined,
    focalLength: exif.FocalLength ? String(exif.FocalLength) : undefined,
    aperture: typeof fNumber === "number" ? `f/${fNumber}` : undefined,
    shutterSpeed: exif.ExposureTime ? `${String(exif.ExposureTime)}s` : undefined,
    iso: typeof exif.ISO === "number" ? exif.ISO : undefined,
    takenAt: exif.DateTimeOriginal instanceof Date ? exif.DateTimeOriginal.toISOString() : undefined,
  };
}
