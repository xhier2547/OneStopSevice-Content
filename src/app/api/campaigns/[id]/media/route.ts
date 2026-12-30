import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_BRAND_GUIDELINES } from "@/lib/brand-defaults";
import {
  appendCampaignMedia,
  getCampaignById,
  removeCampaignMediaAsset,
  reorderPlatformVariants,
} from "@/lib/campaign-store";
import { getImageMetadata, processImageVariant } from "@/lib/media-processor";
import { getMediaUrl, saveMediaBuffer } from "@/lib/storage";
import {
  PLATFORM_SPECS,
  type MediaAsset,
  type PlatformMediaVariant,
} from "@/types/domain";

const MAX_IMAGES = 10;

function safeImageExt(mimeType: string, filename: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/jpeg") return "jpg";
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext && ["jpg", "jpeg", "png", "webp"].includes(ext)) return ext;
  return "jpg";
}

function hydrateBundle(
  bundle: NonNullable<Awaited<ReturnType<typeof getCampaignById>>>
) {
  return {
    ...bundle,
    mediaAssets: bundle.mediaAssets.map((a) => ({
      ...a,
      url: getMediaUrl(a.r2Key),
    })),
    mediaVariants: bundle.mediaVariants.map((v) => ({
      ...v,
      url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
    })),
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (bundle.campaign.postType === "video") {
    return NextResponse.json(
      { error: "Cannot append images to a video campaign." },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form data" },
      { status: 400 }
    );
  }

  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.type.startsWith("image/"));

  if (files.length === 0) {
    return NextResponse.json(
      { error: "Please select at least one image file." },
      { status: 400 }
    );
  }

  const currentCount = bundle.mediaAssets.length;
  if (currentCount + files.length > MAX_IMAGES) {
    return NextResponse.json(
      {
        error: `Maximum ${MAX_IMAGES} images per campaign (currently ${currentCount}).`,
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const maxAssetOrder = bundle.mediaAssets.reduce(
    (max, a) => Math.max(max, a.sortOrder),
    -1
  );

  const newAssets: MediaAsset[] = [];
  const rawBuffers: { asset: MediaAsset; buffer: Buffer }[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const buffer = Buffer.from(await file.arrayBuffer());
    const assetId = randomUUID();
    const ext = safeImageExt(file.type, file.name);
    const r2Key = `campaigns/${id}/raw/${assetId}.${ext}`;
    await saveMediaBuffer(r2Key, buffer, file.type);
    const meta = await getImageMetadata(buffer);

    const asset: MediaAsset = {
      id: assetId,
      campaignId: id,
      r2Key,
      mimeType: file.type,
      mediaType: "image",
      width: meta.width,
      height: meta.height,
      sortOrder: maxAssetOrder + 1 + i,
      aiFocalX: 0.5,
      aiFocalY: 0.5,
      aiDescriptionJp: null,
      createdAt: now,
    };
    newAssets.push(asset);
    rawBuffers.push({ asset, buffer });
  }

  const newVariants: PlatformMediaVariant[] = [];
  for (const post of bundle.platformPosts) {
    const spec = PLATFORM_SPECS[post.platform];
    const existingPostVariants = bundle.mediaVariants.filter(
      (v) => v.platformPostId === post.id
    );
    const baseOrder = existingPostVariants.reduce(
      (max, v) => Math.max(max, v.sortOrder),
      -1
    );
    const selectedCount = existingPostVariants.filter((v) => v.selected).length;
    const defaultAspect =
      existingPostVariants[0]?.aspectRatio ?? spec.defaultAspectRatio;
    const defaultFit = existingPostVariants[0]?.fitMode ?? "smart_crop";

    for (let i = 0; i < rawBuffers.length; i++) {
      const { asset, buffer } = rawBuffers[i];
      const variantId = randomUUID();
      const processed = await processImageVariant({
        sourceBuffer: buffer,
        aspectRatio: defaultAspect,
        fitMode: defaultFit,
        focalX: asset.aiFocalX,
        focalY: asset.aiFocalY,
        brandBgHex: DEFAULT_BRAND_GUIDELINES.brandColors.background,
      });

      const processedR2Key = `campaigns/${id}/processed/${post.platform}/${variantId}-v1.jpg`;
      await saveMediaBuffer(
        processedR2Key,
        processed.buffer,
        processed.contentType
      );

      newVariants.push({
        id: variantId,
        platformPostId: post.id,
        mediaAssetId: asset.id,
        selected: selectedCount + i < spec.maxImages,
        fitMode: defaultFit,
        focalX: asset.aiFocalX,
        focalY: asset.aiFocalY,
        aspectRatio: defaultAspect,
        processedR2Key,
        sortOrder: baseOrder + 1 + i,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const updated = await appendCampaignMedia(id, newAssets, newVariants);
  if (!updated) {
    return NextResponse.json(
      { error: "Failed to append media" },
      { status: 500 }
    );
  }

  return NextResponse.json({ data: hydrateBundle(updated) }, { status: 201 });
}

const reorderSchema = z.object({
  platformPostId: z.string().min(1),
  orderedVariantIds: z.array(z.string().min(1)).min(1),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await reorderPlatformVariants(
    id,
    parsed.data.platformPostId,
    parsed.data.orderedVariantIds
  );
  if (!updated) {
    return NextResponse.json(
      { error: "Failed to reorder variants" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    data: updated.map((v) => ({
      ...v,
      url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
    })),
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const assetId = new URL(request.url).searchParams.get("assetId")?.trim();
  if (!assetId) {
    return NextResponse.json({ error: "Missing assetId" }, { status: 400 });
  }

  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (bundle.mediaAssets.length <= 1) {
    return NextResponse.json(
      { error: "At least one media asset must remain in the campaign." },
      { status: 400 }
    );
  }

  const updated = await removeCampaignMediaAsset(id, assetId);
  if (!updated) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  return NextResponse.json({ data: hydrateBundle(updated) });
}
