import type { ExtractedExif, ProcessedImageResult } from "@/types/photo";

const DEFAULT_DISPLAY_MAX_SIZE = 2400;
const DEFAULT_THUMBNAIL_MAX_SIZE = 1280;
const DEFAULT_WATERMARK_TEXT = "· @ Shawn Si ·";

export type WorkerProgressStage = "extracting" | "processing" | "thumbnail";

type WorkerConfig = {
  displayMaxSize: number;
  thumbnailMaxSize: number;
  watermarkText: string | null;
  createThumbnail: boolean;
  createBlur: boolean;
};

type WorkerProgressMessage = {
  type: "progress";
  stage: WorkerProgressStage;
  percent: number;
};

type WorkerCompleteMessage = {
  type: "complete";
  result: ProcessedImageResult;
};

type WorkerErrorMessage = {
  type: "error";
  message: string;
};

type WorkerOutput = WorkerProgressMessage | WorkerCompleteMessage | WorkerErrorMessage;

const workerCode = `
  importScripts("https://unpkg.com/exifr@7.1.3/dist/full.umd.js");

  const DEFAULT_MARGIN_RATIO = 0.05;
  const DEFAULT_NAME_FONT_RATIO = 0.03;
  const DEFAULT_ACCENT_GAP_RATIO = 0.014;
  const DEFAULT_ACCENT_LENGTH_RATIO = 0.07;
  const DEFAULT_ACCENT_THICKNESS_RATIO = 0.0022;
  const MIN_NAME_FONT_SIZE = 14;
  const MIN_ACCENT_THICKNESS = 1;

  self.onmessage = async (event) => {
    const { file, config } = event.data;

    try {
      self.postMessage({ type: "progress", stage: "extracting", percent: 10 });
      const exif = await extractExif(file);

      self.postMessage({ type: "progress", stage: "processing", percent: 35 });
      const bitmap = await createImageBitmap(file);
      const width = bitmap.width;
      const height = bitmap.height;
      const aspectRatio = Number((width / height).toFixed(2));

      const displayImage = await renderVariant(bitmap, {
        maxSize: config.displayMaxSize,
        baseQuality: 0.86,
        minQuality: 0.68,
        targetBytes: 1150 * 1024,
        maxBytes: 1900 * 1024,
        watermarkText: config.watermarkText,
      });
      let thumbnailImage = displayImage;
      if (config.createThumbnail) {
        self.postMessage({ type: "progress", stage: "thumbnail", percent: 60 });
        thumbnailImage = await renderVariant(bitmap, {
          maxSize: config.thumbnailMaxSize,
          baseQuality: 0.78,
          minQuality: 0.62,
          targetBytes: 460 * 1024,
          maxBytes: 900 * 1024,
          watermarkText: config.watermarkText,
        });
      }
      const blurDataURL = config.createBlur ? await createBlurDataUrl(bitmap) : "";
      bitmap.close();

      self.postMessage({
        type: "complete",
        result: {
          displayImage,
          thumbnailImage,
          blurDataURL,
          exif,
          width,
          height,
          aspectRatio,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "IMAGE_PROCESSING_FAILED";
      self.postMessage({ type: "error", message });
    }
  };

  async function extractExif(file) {
    try {
      if (!self.exifr || !self.exifr.parse) {
        return {};
      }

      const raw = await self.exifr.parse(file).catch(() => null);
      if (!raw || typeof raw !== "object") {
        return {};
      }

      const fNumber = raw.FNumber;
      return {
        make: typeof raw.Make === "string" ? raw.Make : undefined,
        model: typeof raw.Model === "string" ? raw.Model : undefined,
        lens: typeof raw.LensModel === "string" ? raw.LensModel : undefined,
        focalLength: raw.FocalLength ? String(raw.FocalLength) : undefined,
        aperture: typeof fNumber === "number" ? "f/" + fNumber : undefined,
        shutterSpeed: raw.ExposureTime ? String(raw.ExposureTime) + "s" : undefined,
        iso: typeof raw.ISO === "number" ? raw.ISO : undefined,
        takenAt: raw.DateTimeOriginal instanceof Date ? raw.DateTimeOriginal.toISOString() : undefined,
      };
    } catch {
      return {};
    }
  }

  async function renderVariant(bitmap, options) {
    const {
      maxSize,
      baseQuality,
      minQuality,
      targetBytes,
      maxBytes,
      watermarkText,
    } = options;
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to get canvas context");
    }

    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    if (watermarkText) {
      drawWatermark(context, targetWidth, targetHeight, watermarkText);
    }
    return encodeWithBudget(canvas, {
      baseQuality,
      minQuality,
      targetBytes,
      maxBytes,
    });
  }

  async function encodeWithBudget(canvas, options) {
    const maxBytes = Math.max(120000, Number(options.maxBytes || 0));
    const targetBytes = Math.max(100000, Number(options.targetBytes || 0));
    const minQuality = Math.min(0.9, Math.max(0.4, Number(options.minQuality || 0.62)));
    const maxQuality = Math.min(0.94, Math.max(minQuality, Number(options.baseQuality || 0.82)));
    const lowerTarget = Math.round(targetBytes * 0.78);
    const upperTarget = Math.round(targetBytes * 1.22);

    let low = minQuality;
    let high = maxQuality;
    let bestBlob = await canvas.convertToBlob({ type: "image/webp", quality: maxQuality });

    if (bestBlob.size <= maxBytes && bestBlob.size >= lowerTarget) {
      return bestBlob;
    }

    for (let i = 0; i < 7; i += 1) {
      const quality = i === 0 ? (low + high) / 2 : (low + high) / 2;
      const blob = await canvas.convertToBlob({ type: "image/webp", quality });
      if (blob.size <= maxBytes) {
        bestBlob = blob;
      }

      if (blob.size > maxBytes) {
        high = quality - 0.01;
        continue;
      }

      if (blob.size < lowerTarget) {
        low = quality + 0.01;
      } else if (blob.size > upperTarget) {
        high = quality - 0.01;
      } else {
        bestBlob = blob;
        break;
      }
    }

    if (bestBlob.size <= maxBytes) {
      return bestBlob;
    }

    let downscale = 0.95;
    while (downscale > 0.78) {
      const nextWidth = Math.max(1, Math.round(canvas.width * downscale));
      const nextHeight = Math.max(1, Math.round(canvas.height * downscale));
      const downscaled = new OffscreenCanvas(nextWidth, nextHeight);
      const ctx = downscaled.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(canvas, 0, 0, nextWidth, nextHeight);
      const blob = await downscaled.convertToBlob({ type: "image/webp", quality: minQuality });
      if (blob.size <= maxBytes) {
        return blob;
      }
      downscale -= 0.05;
    }

    return bestBlob;
  }

  function drawWatermark(context, width, height, text) {
    const shortEdge = Math.min(width, height);
    const watermarkText = String(text || "· @ Shawn Si ·").trim() || "· @ Shawn Si ·";
    const nameFontSize = Math.max(MIN_NAME_FONT_SIZE, Math.round(shortEdge * DEFAULT_NAME_FONT_RATIO));
    const margin = Math.round(height * DEFAULT_MARGIN_RATIO);
    const accentGap = Math.max(12, Math.round(width * DEFAULT_ACCENT_GAP_RATIO));
    const accentLength = Math.max(24, Math.round(width * DEFAULT_ACCENT_LENGTH_RATIO));
    const accentThickness = Math.max(MIN_ACCENT_THICKNESS, Math.round(shortEdge * DEFAULT_ACCENT_THICKNESS_RATIO));

    context.save();
    context.font = "italic 600 " + nameFontSize + "px 'Palatino Linotype', 'Times New Roman', Georgia, serif";
    context.textBaseline = "alphabetic";
    const textWidth = context.measureText(watermarkText).width;
    const centerX = width / 2;
    const textY = Math.max(nameFontSize + margin, height - margin);
    const textStartX = centerX - textWidth / 2;
    context.fillStyle = "#FFFFFF";
    context.globalAlpha = 0.56;
    context.shadowColor = "rgba(0,0,0,0.28)";
    context.shadowBlur = Math.max(2, Math.round(nameFontSize * 0.3));
    context.fillText(watermarkText, textStartX, textY);

    context.globalAlpha = 0.4;
    context.shadowBlur = 0;
    context.strokeStyle = "#FFFFFF";
    context.lineCap = "round";
    context.lineWidth = accentThickness;
    const accentY = Math.round(textY - nameFontSize * 0.42) + 0.5;
    const leftAccentEnd = textStartX - accentGap;
    const leftAccentStart = leftAccentEnd - accentLength;
    const rightAccentStart = textStartX + textWidth + accentGap;
    const rightAccentEnd = rightAccentStart + accentLength;
    context.beginPath();
    context.moveTo(leftAccentStart, accentY);
    context.lineTo(leftAccentEnd, accentY);
    context.moveTo(rightAccentStart, accentY);
    context.lineTo(rightAccentEnd, accentY);
    context.stroke();

    context.restore();
  }

  async function createBlurDataUrl(bitmap) {
    const canvas = new OffscreenCanvas(10, 10);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to get canvas context");
    }

    context.drawImage(bitmap, 0, 0, 10, 10);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.1 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return "data:image/jpeg;base64," + btoa(binary);
  }
`;

export async function processImageInWorker(
  file: File,
  options?: {
    config?: Partial<WorkerConfig>;
    onProgress?: (progress: WorkerProgressMessage) => void;
  },
): Promise<ProcessedImageResult> {
  const config: WorkerConfig = {
    displayMaxSize: options?.config?.displayMaxSize ?? DEFAULT_DISPLAY_MAX_SIZE,
    thumbnailMaxSize: options?.config?.thumbnailMaxSize ?? DEFAULT_THUMBNAIL_MAX_SIZE,
    watermarkText: options?.config?.watermarkText ?? DEFAULT_WATERMARK_TEXT,
    createThumbnail: options?.config?.createThumbnail ?? true,
    createBlur: options?.config?.createBlur ?? true,
  };

  return new Promise((resolve, reject) => {
    const blob = new Blob([workerCode], { type: "application/javascript" });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    worker.onmessage = (event: MessageEvent<WorkerOutput>) => {
      const message = event.data;
      if (message.type === "progress") {
        options?.onProgress?.(message);
        return;
      }

      worker.terminate();
      URL.revokeObjectURL(workerUrl);

      if (message.type === "error") {
        reject(new Error(message.message));
        return;
      }

      resolve({
        ...message.result,
        exif: normalizeExif(message.result.exif),
      });
    };

    worker.onerror = () => {
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      reject(new Error("IMAGE_WORKER_FAILED"));
    };

    worker.postMessage({ file, config });
  });
}

function normalizeExif(exif: ExtractedExif | undefined): ExtractedExif {
  if (!exif) {
    return {};
  }

  return {
    make: exif.make,
    model: exif.model,
    lens: exif.lens,
    focalLength: exif.focalLength,
    aperture: exif.aperture,
    shutterSpeed: exif.shutterSpeed,
    iso: exif.iso,
    takenAt: exif.takenAt,
  };
}
