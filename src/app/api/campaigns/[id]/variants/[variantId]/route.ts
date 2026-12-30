import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { FIT_MODES } from "@/types/domain";
import { DEFAULT_BRAND_GUIDELINES } from "@/lib/brand-defaults";
import { getCampaignById, updateMediaVariant } from "@/lib/campaign-store";
import {
  parseTargetDimensions,
  processImageVariant,
} from "@/lib/media-processor";
import {
  VIDEO_ASPECT_DIMENSIONS,
  processVideoVariant,
} from "@/lib/video-processor";
import { getMediaUrl, readMediaBuffer, saveMediaBuffer } from "@/lib/storage";

const patchVariantSchema = z.object({
  fitMode: z.enum(FIT_MODES).optional(),
  focalX: z.number().min(0).max(1).optional(),
  focalY: z.number().min(0).max(1).optional(),
  aspectRatio: z
    .string()
    .refine(
      (val) =>
        val === "free" ||
        val === "original" ||
        parseTargetDimensions(val) !== null ||
        val in VIDEO_ASPECT_DIMENSIONS,
      "Unsupported aspect ratio or custom dimension (200–2400 px)"
    )
    .optional(),
  selected: z.boolean().optional(),
  cropRect: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      width: z.number().min(0.05).max(1),
      height: z.number().min(0.05).max(1),
    })
    .optional(),
  rotateDeg: z.number().min(-180).max(180).optional(),
  flipH: z.boolean().optional(),
  brandBgHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  padPercent: z.number().min(0).max(20).optional(),
  blurSigma: z.number().min(8).max(50).optional(),
  blurBrightness: z.number().min(0.45).max(1.15).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; variantId: string }> }
) {
  const { id, variantId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchVariantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const existing = bundle.mediaVariants.find((v) => v.id === variantId);
  if (!existing) {
    return NextResponse.json({ error: "Media variant not found" }, { status: 404 });
  }

  const patch = parsed.data;
  const hasVisualTransform =
    patch.cropRect !== undefined ||
    patch.rotateDeg !== undefined ||
    patch.flipH !== undefined ||
    patch.brandBgHex !== undefined ||
    patch.padPercent !== undefined ||
    patch.blurSigma !== undefined ||
    patch.blurBrightness !== undefined;
  const needsRerender =
    hasVisualTransform ||
    (patch.fitMode !== undefined && patch.fitMode !== existing.fitMode) ||
    (patch.focalX !== undefined && Math.abs(patch.focalX - existing.focalX) > 0.001) ||
    (patch.focalY !== undefined && Math.abs(patch.focalY - existing.focalY) > 0.001) ||
    (patch.aspectRatio !== undefined && patch.aspectRatio !== existing.aspectRatio);

  let nextR2Key = existing.processedR2Key ?? null;
  let nextAspectRatio = patch.aspectRatio ?? existing.aspectRatio;

  if (needsRerender) {
    const asset = bundle.mediaAssets.find((a) => a.id === existing.mediaAssetId);
    if (!asset) {
      return NextResponse.json(
        { error: "Source media asset not found" },
        { status: 404 }
      );
    }

    const post = bundle.platformPosts.find((p) => p.id === existing.platformPostId);
    const platformSlug = post?.platform ?? "generic";

    const sourceBuffer = await readMediaBuffer(asset.r2Key);
    const versionTag = randomUUID().slice(0, 8);
    const isVideo =
      asset.mediaType === "video" || asset.mimeType.startsWith("video/");

    if (isVideo) {
      const ext = asset.r2Key.split(".").pop()?.toLowerCase() ?? "mp4";
      const processedVideo = await processVideoVariant({
        sourceBuffer,
        sourceExt: ext,
        aspectRatio: patch.aspectRatio ?? existing.aspectRatio,
        fitMode: patch.fitMode ?? existing.fitMode,
        focalX: patch.focalX ?? existing.focalX,
        focalY: patch.focalY ?? existing.focalY,
        brandBgHex: DEFAULT_BRAND_GUIDELINES.brandColors.background,
      });

      nextR2Key = `campaigns/${id}/processed/${platformSlug}/${variantId}-${versionTag}.mp4`;
      await saveMediaBuffer(
        nextR2Key,
        processedVideo.buffer,
        processedVideo.contentType
      );
    } else {
      const processed = await processImageVariant({
        sourceBuffer,
        aspectRatio: patch.aspectRatio ?? existing.aspectRatio,
        fitMode: patch.fitMode ?? existing.fitMode,
        focalX: patch.focalX ?? existing.focalX,
        focalY: patch.focalY ?? existing.focalY,
        brandBgHex:
          patch.brandBgHex ?? DEFAULT_BRAND_GUIDELINES.brandColors.background,
        padPercent: patch.padPercent,
        blurSigma: patch.blurSigma,
        blurBrightness: patch.blurBrightness,
        cropRect: patch.cropRect,
        rotateDeg: patch.rotateDeg,
        flipH: patch.flipH,
      });

      if (patch.cropRect && (nextAspectRatio === "free" || nextAspectRatio === "original")) {
        nextAspectRatio = `${processed.width}x${processed.height}`;
      }

      nextR2Key = `campaigns/${id}/processed/${platformSlug}/${variantId}-${versionTag}.jpg`;
      await saveMediaBuffer(nextR2Key, processed.buffer, processed.contentType);
    }
  }

  const updated = await updateMediaVariant(id, variantId, {
    fitMode: patch.fitMode ?? existing.fitMode,
    focalX: patch.focalX ?? existing.focalX,
    focalY: patch.focalY ?? existing.focalY,
    aspectRatio: nextAspectRatio,
    selected: patch.selected ?? existing.selected,
    processedR2Key: nextR2Key,
  });

  if (!updated) {
    return NextResponse.json({ error: "Failed to update variant" }, { status: 500 });
  }

  return NextResponse.json({
    data: {
      ...updated,
      url: updated.processedR2Key ? getMediaUrl(updated.processedR2Key) : null,
    },
  });
}
