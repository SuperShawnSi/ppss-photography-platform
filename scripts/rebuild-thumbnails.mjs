#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const DEFAULT_THUMB_MAX_SIZE = 1200;
const DEFAULT_THUMB_QUALITY = 74;
const DEFAULT_PHOTO_MAX_SIZE = 2200;
const DEFAULT_PHOTO_QUALITY = 82;
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_WATERMARK_TEXT = "@ Shawn Si";
const DEFAULT_CACHE_CONTROL = "public, max-age=31536000, immutable";

function parseArgs(argv) {
  const args = {
    dryRun: false,
    limit: undefined,
    concurrency: DEFAULT_CONCURRENCY,
    thumbMaxSize: DEFAULT_THUMB_MAX_SIZE,
    thumbQuality: DEFAULT_THUMB_QUALITY,
    photoMaxSize: DEFAULT_PHOTO_MAX_SIZE,
    photoQuality: DEFAULT_PHOTO_QUALITY,
    rebuildPhotos: false,
    watermarkText: DEFAULT_WATERMARK_TEXT,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (raw === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    if (raw === "--limit") {
      args.limit = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--concurrency") {
      args.concurrency = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--thumb-max-size") {
      args.thumbMaxSize = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--thumb-quality") {
      args.thumbQuality = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--photo-max-size") {
      args.photoMaxSize = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--photo-quality") {
      args.photoQuality = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (raw === "--rebuild-photos") {
      args.rebuildPhotos = true;
      continue;
    }
    if (raw === "--watermark") {
      args.watermarkText = String(argv[i + 1] || "").trim() || DEFAULT_WATERMARK_TEXT;
      i += 1;
      continue;
    }
  }

  args.concurrency = clampInt(args.concurrency, 1, 16, DEFAULT_CONCURRENCY);
  args.thumbMaxSize = clampInt(args.thumbMaxSize, 400, 4096, DEFAULT_THUMB_MAX_SIZE);
  args.thumbQuality = clampInt(args.thumbQuality, 40, 95, DEFAULT_THUMB_QUALITY);
  args.photoMaxSize = clampInt(args.photoMaxSize, 1200, 6000, DEFAULT_PHOTO_MAX_SIZE);
  args.photoQuality = clampInt(args.photoQuality, 50, 95, DEFAULT_PHOTO_QUALITY);
  args.limit = normalizeLimit(args.limit);

  return args;
}

function clampInt(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function normalizeLimit(value) {
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.floor(value);
}

function loadEnvFiles() {
  const cwd = process.cwd();
  for (const file of [".env.local", ".env"]) {
    const fullPath = path.join(cwd, file);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, "");
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

function readRequiredEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`Missing environment variable: ${name}`);
  return value.trim();
}

function normalizeDir(raw, fallback) {
  const value = (raw || fallback).trim();
  return value.replace(/^\/+|\/+$/g, "");
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildWatermarkSvg(width, height, rawText) {
  const text = escapeXml(rawText || DEFAULT_WATERMARK_TEXT);
  const shortEdge = Math.min(width, height);
  const nameFontSize = Math.max(14, Math.round(shortEdge * 0.03));
  const margin = Math.round(height * 0.05);
  const accentGap = Math.max(12, Math.round(width * 0.014));
  const accentLength = Math.max(24, Math.round(width * 0.07));
  const accentThickness = Math.max(1, Math.round(shortEdge * 0.0022));

  const centerX = width / 2;
  const textY = Math.max(nameFontSize + margin, height - margin);
  const estimatedTextWidth = Math.max(72, text.length * nameFontSize * 0.56);
  const leftAccentEnd = centerX - estimatedTextWidth / 2 - accentGap;
  const leftAccentStart = leftAccentEnd - accentLength;
  const rightAccentStart = centerX + estimatedTextWidth / 2 + accentGap;
  const rightAccentEnd = rightAccentStart + accentLength;
  const accentY = Math.round(textY - nameFontSize * 0.42) + 0.5;

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
      <feDropShadow dx="0" dy="1" stdDeviation="${Math.max(1, Math.round(nameFontSize * 0.3))}" flood-color="rgba(0,0,0,0.28)"/>
    </filter>
  </defs>
  <g filter="url(#shadow)">
    <text
      x="${centerX}"
      y="${textY}"
      text-anchor="middle"
      fill="rgba(255,255,255,0.56)"
      font-family="'Palatino Linotype','Times New Roman',Georgia,serif"
      font-style="italic"
      font-weight="600"
      font-size="${nameFontSize}"
    >${text}</text>
  </g>
  <line x1="${leftAccentStart}" y1="${accentY}" x2="${leftAccentEnd}" y2="${accentY}" stroke="rgba(255,255,255,0.4)" stroke-width="${accentThickness}" stroke-linecap="round" />
  <line x1="${rightAccentStart}" y1="${accentY}" x2="${rightAccentEnd}" y2="${accentY}" stroke="rgba(255,255,255,0.4)" stroke-width="${accentThickness}" stroke-linecap="round" />
</svg>
`.trim();
}

function deriveThumbnailKeyFromOriginal(originalKey, photoDir, thumbnailDir) {
  const normalizedPhotoDir = normalizeDir(photoDir, "photos");
  const normalizedThumbDir = normalizeDir(thumbnailDir, "thumbnails");
  const prefix = `${normalizedPhotoDir}/`;
  if (!originalKey.startsWith(prefix) || !originalKey.toLowerCase().endsWith(".webp")) return null;
  const baseName = path.basename(originalKey, ".webp");
  return `${normalizedThumbDir}/${baseName}_thumb.webp`;
}

async function listOriginalKeys(s3, bucket, prefix, limit) {
  let continuationToken;
  const keys = [];

  while (true) {
    const response = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    for (const item of response.Contents || []) {
      if (item.Key) {
        keys.push(item.Key);
        if (limit && keys.length >= limit) return keys;
      }
    }

    if (!response.IsTruncated || !response.NextContinuationToken) break;
    continuationToken = response.NextContinuationToken;
  }

  return keys;
}

async function renderWatermarkedWebp(sourceBuffer, maxSize, quality, watermarkText) {
  const resizedBuffer = await sharp(sourceBuffer)
    .resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true })
    .toBuffer();
  const meta = await sharp(resizedBuffer).metadata();
  const width = meta.width || maxSize;
  const height = meta.height || maxSize;
  const watermarkSvg = buildWatermarkSvg(width, height, watermarkText);

  const outputBuffer = await sharp(resizedBuffer)
    .composite([{ input: Buffer.from(watermarkSvg), blend: "over" }])
    .webp({ quality })
    .toBuffer();

  return { outputBuffer, width, height };
}

async function rebuildOneAsset(task, context) {
  const {
    s3,
    privateBucket,
    publicBucket,
    cacheControl,
    dryRun,
    rebuildPhotos,
    photoMaxSize,
    photoQuality,
    thumbMaxSize,
    thumbQuality,
    watermarkText,
  } = context;
  const { originalKey, thumbnailKey } = task;

  if (dryRun) {
    return { dryRun: true, originalKey, thumbnailKey, rebuiltPhoto: rebuildPhotos };
  }

  const originalObject = await s3.send(new GetObjectCommand({ Bucket: privateBucket, Key: originalKey }));
  if (!originalObject.Body) throw new Error(`Empty body for ${originalKey}`);
  const originalBuffer = await streamToBuffer(originalObject.Body);
  const orientedBuffer = await sharp(originalBuffer).rotate().toBuffer();

  let photoBytes = 0;
  if (rebuildPhotos) {
    const photo = await renderWatermarkedWebp(orientedBuffer, photoMaxSize, photoQuality, watermarkText);
    photoBytes = photo.outputBuffer.length;
    await s3.send(
      new PutObjectCommand({
        Bucket: privateBucket,
        Key: originalKey,
        Body: photo.outputBuffer,
        ContentType: "image/webp",
        CacheControl: cacheControl,
      }),
    );
  }

  const thumbnail = await renderWatermarkedWebp(orientedBuffer, thumbMaxSize, thumbQuality, watermarkText);
  await s3.send(
    new PutObjectCommand({
      Bucket: publicBucket,
      Key: thumbnailKey,
      Body: thumbnail.outputBuffer,
      ContentType: "image/webp",
      CacheControl: cacheControl,
    }),
  );

  return {
    dryRun: false,
    originalKey,
    thumbnailKey,
    photoBytes,
    thumbBytes: thumbnail.outputBuffer.length,
    rebuiltPhoto: rebuildPhotos,
  };
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = [];
  let index = 0;
  let active = 0;

  return new Promise((resolve) => {
    function launchNext() {
      if (index >= items.length && active === 0) {
        resolve(results);
        return;
      }

      while (active < concurrency && index < items.length) {
        const currentIndex = index;
        const item = items[currentIndex];
        index += 1;
        active += 1;

        Promise.resolve(worker(item, currentIndex))
          .then((value) => {
            results[currentIndex] = { status: "fulfilled", value };
          })
          .catch((reason) => {
            results[currentIndex] = { status: "rejected", reason };
          })
          .finally(() => {
            active -= 1;
            launchNext();
          });
      }
    }

    launchNext();
  });
}

async function main() {
  loadEnvFiles();
  const args = parseArgs(process.argv.slice(2));

  const accountId = readRequiredEnv("R2_ACCOUNT_ID");
  const accessKeyId = readRequiredEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = readRequiredEnv("R2_SECRET_ACCESS_KEY");
  const privateBucket = readRequiredEnv("R2_PRIVATE_BUCKET_NAME");
  const publicBucket = readRequiredEnv("R2_PUBLIC_BUCKET_NAME");
  const photoDir = normalizeDir(process.env.R2_PHOTO_DIR, "photos");
  const thumbnailDir = normalizeDir(process.env.R2_THUMBNAIL_DIR, "thumbnails");
  const cacheControl = (process.env.R2_CACHE_CONTROL || DEFAULT_CACHE_CONTROL).trim() || DEFAULT_CACHE_CONTROL;

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  console.log("Listing originals from private bucket...");
  const originalKeys = await listOriginalKeys(s3, privateBucket, `${photoDir}/`, args.limit);
  if (originalKeys.length === 0) {
    console.log("No originals found. Done.");
    return;
  }

  const tasks = originalKeys
    .map((originalKey) => ({
      originalKey,
      thumbnailKey: deriveThumbnailKeyFromOriginal(originalKey, photoDir, thumbnailDir),
    }))
    .filter((item) => Boolean(item.thumbnailKey))
    .map((item) => ({ originalKey: item.originalKey, thumbnailKey: item.thumbnailKey }));

  console.log(
    [
      `Found ${tasks.length} file(s).`,
      `Mode: ${args.dryRun ? "dry-run" : "write"}`,
      `Concurrency: ${args.concurrency}`,
      `RebuildPhotos: ${args.rebuildPhotos ? "yes" : "no"}`,
      `PhotoMax/Quality: ${args.photoMaxSize}/${args.photoQuality}`,
      `ThumbMax/Quality: ${args.thumbMaxSize}/${args.thumbQuality}`,
      `Watermark: ${args.watermarkText}`,
    ].join(" "),
  );

  let success = 0;
  let failed = 0;
  let totalPhotoBytes = 0;
  let totalThumbBytes = 0;

  const results = await runWithConcurrency(tasks, args.concurrency, async (task, idx) => {
    const result = await rebuildOneAsset(task, {
      s3,
      privateBucket,
      publicBucket,
      cacheControl,
      dryRun: args.dryRun,
      rebuildPhotos: args.rebuildPhotos,
      photoMaxSize: args.photoMaxSize,
      photoQuality: args.photoQuality,
      thumbMaxSize: args.thumbMaxSize,
      thumbQuality: args.thumbQuality,
      watermarkText: args.watermarkText,
    });

    console.log(
      `[${idx + 1}/${tasks.length}] ${result.dryRun ? "DRY" : "OK "} ${task.originalKey} -> ${task.thumbnailKey}${result.rebuiltPhoto ? " (photo+thumb)" : " (thumb)"} `,
    );
    return result;
  });

  for (const entry of results) {
    if (entry && entry.status === "fulfilled") {
      success += 1;
      totalPhotoBytes += entry.value.photoBytes || 0;
      totalThumbBytes += entry.value.thumbBytes || 0;
    } else {
      failed += 1;
      const message =
        entry && entry.status === "rejected"
          ? entry.reason instanceof Error
            ? entry.reason.message
            : String(entry.reason)
          : "Unknown error";
      console.error("FAILED:", message);
    }
  }

  console.log(
    `Done. success=${success} failed=${failed} photoBytes=${totalPhotoBytes} thumbBytes=${totalThumbBytes} mode=${args.dryRun ? "dry-run" : "write"}`,
  );

  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
