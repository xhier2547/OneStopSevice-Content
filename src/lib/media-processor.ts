import sharp from "sharp";
import type { FitMode } from "@/types/domain";

export const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1200, height: 675 },
  "1.91:1": { width: 1200, height: 627 },
  "4:3": { width: 1200, height: 900 },
  "3:2": { width: 1200, height: 800 },
  "9:16": { width: 1080, height: 1920 },
};

export function parseTargetDimensions(
  aspectRatio: string
): { width: number; height: number } | null {
  const preset = ASPECT_DIMENSIONS[aspectRatio];
  if (preset) return preset;
  const match = aspectRatio.trim().match(/^(\d{3,4})x(\d{3,4})$/i);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 200 ||
    width > 2400 ||
    height < 200 ||
    height > 2400
  ) {
    return null;
  }
  return { width, height };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

export async function getImageMetadata(
  buffer: Buffer
): Promise<{ width: number; height: number }> {
  const meta = await sharp(buffer).rotate().metadata();
  return {
    width: meta.width ?? 1080,
    height: meta.height ?? 1080,
  };
}

export interface ProcessImageParams {
  sourceBuffer: Buffer;
  aspectRatio: string;
  fitMode: FitMode;
  focalX: number;
  focalY: number;
  brandBgHex?: string;
}

export interface ProcessedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: "image/jpeg";
}

export async function processImageVariant(
  params: ProcessImageParams
): Promise<ProcessedImageResult> {
  const target =
    parseTargetDimensions(params.aspectRatio) ?? ASPECT_DIMENSIONS["4:5"];
  const { width: targetW, height: targetH } = target;

  // Normalize EXIF orientation first into a clean buffer
  const normalized = await sharp(params.sourceBuffer).rotate().toBuffer();

  if (params.fitMode === "blur_pad") {
    const background = await sharp(normalized)
      .resize(targetW, targetH, { fit: "cover", position: "center" })
      .blur(28)
      .modulate({ brightness: 0.78 })
      .toBuffer();

    const foreground = await sharp(normalized)
      .resize(targetW, targetH, { fit: "inside", withoutEnlargement: false })
      .toBuffer();

    const buffer = await sharp(background)
      .composite([{ input: foreground, gravity: "center" }])
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();

    return { buffer, width: targetW, height: targetH, contentType: "image/jpeg" };
  }

  if (params.fitMode === "solid_pad") {
    const bgHex =
      params.brandBgHex && /^#[0-9a-fA-F]{6}$/.test(params.brandBgHex)
        ? params.brandBgHex
        : "#f4f4f5";

    const foreground = await sharp(normalized)
      .resize(Math.round(targetW * 0.92), Math.round(targetH * 0.92), {
        fit: "inside",
        withoutEnlargement: false,
      })
      .toBuffer();

    const buffer = await sharp({
      create: {
        width: targetW,
        height: targetH,
        channels: 3,
        background: bgHex,
      },
    })
      .composite([{ input: foreground, gravity: "center" }])
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();

    return { buffer, width: targetW, height: targetH, contentType: "image/jpeg" };
  }

  // Default: smart_crop centered around (focalX, focalY)
  const meta = await sharp(normalized).metadata();
  const srcW = Math.max(1, meta.width ?? targetW);
  const srcH = Math.max(1, meta.height ?? targetH);

  const srcRatio = srcW / srcH;
  const targetRatio = targetW / targetH;

  let cropW = srcW;
  let cropH = srcH;

  if (srcRatio > targetRatio) {
    // Source is wider than target — crop left/right
    cropW = Math.max(1, Math.round(srcH * targetRatio));
    cropH = srcH;
  } else {
    // Source is taller than target — crop top/bottom
    cropW = srcW;
    cropH = Math.max(1, Math.round(srcW / targetRatio));
  }

  const fx = clamp01(params.focalX);
  const fy = clamp01(params.focalY);

  const idealLeft = Math.round(fx * srcW - cropW / 2);
  const idealTop = Math.round(fy * srcH - cropH / 2);

  const left = Math.max(0, Math.min(srcW - cropW, idealLeft));
  const top = Math.max(0, Math.min(srcH - cropH, idealTop));

  const buffer = await sharp(normalized)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(targetW, targetH)
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  return { buffer, width: targetW, height: targetH, contentType: "image/jpeg" };
}
