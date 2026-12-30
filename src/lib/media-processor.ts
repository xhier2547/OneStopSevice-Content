import sharp from "sharp";
import type { FitMode } from "@/types/domain";

export const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  "4:5": { width: 1080, height: 1350 },
  "3:4": { width: 1080, height: 1440 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1200, height: 675 },
  "1.91:1": { width: 1200, height: 627 },
  "4:3": { width: 1200, height: 900 },
  "3:2": { width: 1200, height: 800 },
  "9:16": { width: 1080, height: 1920 },
};

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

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
  padPercent?: number;
  blurSigma?: number;
  blurBrightness?: number;
  cropRect?: CropRect;
  rotateDeg?: number;
  flipH?: boolean;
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
  const bgHex =
    params.brandBgHex && /^#[0-9a-fA-F]{6}$/.test(params.brandBgHex)
      ? params.brandBgHex
      : "#f4f4f5";

  // Normalize EXIF orientation first, then apply optional flip & rotation
  let pipeline = sharp(params.sourceBuffer).rotate();
  if (params.flipH) {
    pipeline = pipeline.flop();
  }
  const rotateDeg =
    typeof params.rotateDeg === "number" && Number.isFinite(params.rotateDeg)
      ? params.rotateDeg
      : 0;
  if (Math.abs(rotateDeg) > 0.01) {
    pipeline = pipeline.rotate(rotateDeg, { background: bgHex });
  }
  const normalized = await pipeline.toBuffer();

  // Explicit interactive crop box (normalized 0..1 relative to transformed image)
  if (params.cropRect) {
    const meta = await sharp(normalized).metadata();
    const srcW = Math.max(1, meta.width ?? 1080);
    const srcH = Math.max(1, meta.height ?? 1080);

    const nx = clamp01(params.cropRect.x);
    const ny = clamp01(params.cropRect.y);
    const nw = Math.max(0.05, Math.min(1 - nx, clamp01(params.cropRect.width)));
    const nh = Math.max(0.05, Math.min(1 - ny, clamp01(params.cropRect.height)));

    const left = Math.max(0, Math.min(srcW - 1, Math.round(nx * srcW)));
    const top = Math.max(0, Math.min(srcH - 1, Math.round(ny * srcH)));
    const width = Math.max(1, Math.min(srcW - left, Math.round(nw * srcW)));
    const height = Math.max(1, Math.min(srcH - top, Math.round(nh * srcH)));

    const croppedBuffer = await sharp(normalized)
      .extract({ left, top, width, height })
      .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90, mozjpeg: true })
      .toBuffer();

    const outMeta = await sharp(croppedBuffer).metadata();
    return {
      buffer: croppedBuffer,
      width: outMeta.width ?? width,
      height: outMeta.height ?? height,
      contentType: "image/jpeg",
    };
  }

  const target =
    parseTargetDimensions(params.aspectRatio) ?? ASPECT_DIMENSIONS["4:5"];
  const { width: targetW, height: targetH } = target;

  if (params.fitMode === "blur_pad") {
    const blurSigma =
      typeof params.blurSigma === "number" && Number.isFinite(params.blurSigma)
        ? Math.max(8, Math.min(50, params.blurSigma))
        : 28;
    const blurBrightness =
      typeof params.blurBrightness === "number" &&
      Number.isFinite(params.blurBrightness)
        ? Math.max(0.45, Math.min(1.15, params.blurBrightness))
        : 0.78;

    const background = await sharp(normalized)
      .resize(targetW, targetH, { fit: "cover", position: "center" })
      .blur(blurSigma)
      .modulate({ brightness: blurBrightness })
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
    const padPercent =
      typeof params.padPercent === "number" && Number.isFinite(params.padPercent)
        ? Math.max(0, Math.min(20, params.padPercent))
        : 8;
    const scale = 1 - padPercent / 100;

    const foreground = await sharp(normalized)
      .resize(Math.round(targetW * scale), Math.round(targetH * scale), {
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
