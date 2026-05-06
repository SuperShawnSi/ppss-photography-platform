"use client";

import { useCallback, useState } from "react";
import { checkImageProcessingSupport, ImageProcessingErrors, processImageInWorker } from "@/lib/image";
import type { ExtractedExif } from "@/types/photo";

type UploadInput = {
  title: string;
  categoryId: string;
  collectionIds?: string[];
  location?: string;
  description?: string;
  tags?: string[];
  isPublished?: boolean;
  file: File;
};

type UploadResult = {
  id: string;
};

type UploadStage = "idle" | "checking" | "extracting" | "processing" | "uploading" | "complete" | "error";

type UploadProgress = {
  stage: UploadStage;
  percent: number;
  message: string;
};

const initialProgress: UploadProgress = {
  stage: "idle",
  percent: 0,
  message: "准备上传",
};

export function useUploadPhoto() {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress>(initialProgress);

  const upload = useCallback(async (input: UploadInput): Promise<UploadResult> => {
    setIsUploading(true);
    setError(null);
    setProgress({
      stage: "checking",
      percent: 5,
      message: "检查浏览器兼容性...",
    });

    try {
      if (!input.file.type.startsWith("image/")) {
        throw new Error(ImageProcessingErrors.INVALID_FILE_TYPE);
      }

      const support = checkImageProcessingSupport();
      if (!support.supported) {
        throw new Error(support.reason ?? ImageProcessingErrors.BROWSER_NOT_SUPPORTED);
      }

      const processed = isE2eBypassEnabled()
        ? {
            displayImage: input.file,
            thumbnailImage: input.file,
            blurDataURL: "data:image/jpeg;base64,",
            exif: {},
            width: 1,
            height: 1,
            aspectRatio: 1,
          }
        : await processImageInWorker(input.file, {
            onProgress: ({ stage, percent }) => {
              if (stage === "extracting") {
                setProgress({
                  stage: "extracting",
                  percent: Math.max(5, Math.min(15, percent)),
                  message: "读取照片信息...",
                });
                return;
              }

              setProgress({
                stage: "processing",
                percent: Math.max(15, Math.min(70, percent)),
                message: `处理图片中... ${percent}%`,
              });
            },
          });

      const formData = new FormData();
      formData.set("title", input.title);
      formData.set("categoryId", input.categoryId);
      formData.set("collectionIds", JSON.stringify(input.collectionIds ?? []));
      formData.set("location", input.location ?? "");
      formData.set("description", input.description ?? "");
      formData.set("tags", JSON.stringify(input.tags ?? []));
      formData.set("isPublished", String(Boolean(input.isPublished)));
      formData.set(
        "compressedImage",
        new File([processed.displayImage], `${crypto.randomUUID()}.webp`, { type: "image/webp" }),
      );
      formData.set(
        "thumbnail",
        new File([processed.thumbnailImage], `${crypto.randomUUID()}_thumb.webp`, { type: "image/webp" }),
      );
      formData.set("blurDataURL", processed.blurDataURL);
      formData.set("width", String(processed.width));
      formData.set("height", String(processed.height));
      formData.set("aspectRatio", String(processed.aspectRatio));
      formData.set("exif", JSON.stringify(stripEmptyExif(processed.exif)));

      setProgress({
        stage: "uploading",
        percent: 75,
        message: "上传中...",
      });

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      setProgress({
        stage: "uploading",
        percent: 95,
        message: "上传中... 95%",
      });

      if (!response.ok) {
        throw new Error(await extractUploadErrorMessage(response));
      }

      const payload = await parseJsonResponse(response);
      if (!payload || typeof payload !== "object" || !("id" in payload)) {
        throw new Error("UPLOAD_INVALID_RESPONSE");
      }
      setProgress({
        stage: "complete",
        percent: 100,
        message: "上传完成!",
      });
      return payload as UploadResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : "UPLOAD_FAILED";
      setError(message);
      setProgress({
        stage: "error",
        percent: 0,
        message,
      });
      throw err;
    } finally {
      setIsUploading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setProgress(initialProgress);
  }, []);

  return {
    upload,
    progress,
    isUploading,
    error,
    reset,
  };
}

function stripEmptyExif(exif: ExtractedExif): ExtractedExif {
  return Object.fromEntries(
    Object.entries(exif).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  ) as ExtractedExif;
}

function isE2eBypassEnabled(): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  return document.cookie.includes("e2e-admin-bypass=1");
}

export async function parseJsonResponse(response: Response): Promise<unknown | null> {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function extractUploadErrorMessage(response: Response): Promise<string> {
  const payload = await parseJsonResponse(response);
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string" && error) {
      return error;
    }
  }

  if (response.status >= 500) {
    return "UPLOAD_SERVER_ERROR";
  }

  return "UPLOAD_FAILED";
}
