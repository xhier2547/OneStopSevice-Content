import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import type { FitMode } from "@/types/domain";

const execFileAsync = promisify(execFile);

export const VIDEO_ASPECT_DIMENSIONS: Record<
  string,
  { width: number; height: number }
> = {
  "9:16": { width: 720, height: 1280 },
  "4:5": { width: 720, height: 900 },
  "1:1": { width: 720, height: 720 },
  "16:9": { width: 1280, height: 720 },
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

export function resolveFfmpegPath(): string {
  if (typeof ffmpegStatic === "string" && existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  return "ffmpeg";
}

export function isFfmpegAvailable(): boolean {
  return typeof ffmpegStatic === "string" && existsSync(ffmpegStatic);
}

export interface ProcessVideoParams {
  sourceBuffer: Buffer;
  sourceExt?: string;
  aspectRatio: string;
  fitMode: FitMode;
  focalX: number;
  focalY: number;
  brandBgHex?: string;
}

export interface ProcessedVideoResult {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: "video/mp4";
  transcoded: boolean;
}

function toFfmpegHexColor(hex?: string): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
    return `0x${hex.slice(1)}`;
  }
  return "0xf4f4f5";
}

export async function processVideoVariant(
  params: ProcessVideoParams
): Promise<ProcessedVideoResult> {
  const target =
    VIDEO_ASPECT_DIMENSIONS[params.aspectRatio] ??
    VIDEO_ASPECT_DIMENSIONS["9:16"];
  const { width: W, height: H } = target;
  const fx = clamp01(params.focalX);
  const fy = clamp01(params.focalY);
  const ext = (params.sourceExt ?? "mp4").replace(/[^a-z0-9]/gi, "") || "mp4";

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "alt-video-"));
  const inputPath = path.join(tempDir, `input.${ext}`);
  const outputPath = path.join(tempDir, "output.mp4");

  try {
    await writeFile(inputPath, params.sourceBuffer);

    const ffmpegBin = resolveFfmpegPath();
    const args: string[] = ["-y", "-i", inputPath];

    if (params.fitMode === "blur_pad") {
      const filterComplex = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:5,eq=brightness=-0.12[bg];[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[v]`;
      args.push("-filter_complex", filterComplex, "-map", "[v]", "-map", "0:a?");
    } else if (params.fitMode === "solid_pad") {
      const fgW = Math.round((W * 0.92) / 2) * 2;
      const fgH = Math.round((H * 0.92) / 2) * 2;
      const color = toFfmpegHexColor(params.brandBgHex);
      args.push(
        "-vf",
        `scale=${fgW}:${fgH}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${color}`
      );
    } else {
      // smart_crop centered around (focalX, focalY)
      const vf = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}:'min(max(0,iw*${fx.toFixed(3)}-${W}/2),iw-${W})':'min(max(0,ih*${fy.toFixed(3)}-${H}/2),ih-${H})'`;
      args.push("-vf", vf);
    }

    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "26",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      "-t",
      "60",
      outputPath
    );

    await execFileAsync(ffmpegBin, args, { maxBuffer: 10 * 1024 * 1024 });
    const outBuffer = await readFile(outputPath);

    return {
      buffer: outBuffer,
      width: W,
      height: H,
      contentType: "video/mp4",
      transcoded: true,
    };
  } catch (err) {
    console.warn("[video-processor] FFmpeg fallback (returning source):", err);
    return {
      buffer: params.sourceBuffer,
      width: W,
      height: H,
      contentType: "video/mp4",
      transcoded: false,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
