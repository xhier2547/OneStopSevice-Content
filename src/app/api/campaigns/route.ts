import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  FIT_MODES,
  OUTPUT_LANGUAGES,
  PLATFORMS,
  PLATFORM_SPECS,
  type FitMode,
  type MediaAsset,
  type OutputLanguage,
  type Platform,
  type PlatformMediaVariant,
  type PlatformPost,
} from "@/types/domain";
import { getBrandGuidelines } from "@/lib/brand-store";
import { getApprovedKnowledgeContext } from "@/lib/knowledge-store";
import { listCampaigns, saveCampaignBundle } from "@/lib/campaign-store";
import { getImageMetadata, processImageVariant } from "@/lib/media-processor";
import { processVideoVariant } from "@/lib/video-processor";
import {
  detectImageFocalPoint,
  generatePlatformCopies,
  type AiSource,
} from "@/lib/ai/gemini";
import { getMediaUrl, saveMediaBuffer } from "@/lib/storage";

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50MB

function safeExtension(mimeType: string, filename: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "video/mp4") return "mp4";
  if (mimeType === "video/quicktime") return "mov";
  if (mimeType === "video/webm") return "webm";
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext && ["jpg", "jpeg", "png", "webp", "mp4", "mov", "webm"].includes(ext)) {
    return ext;
  }
  return "jpg";
}

export async function GET() {
  const bundles = await listCampaigns();
  return NextResponse.json({
    data: bundles.map((b) => ({
      ...b,
      mediaAssets: b.mediaAssets.map((a) => ({ ...a, url: getMediaUrl(a.r2Key) })),
      mediaVariants: b.mediaVariants.map((v) => ({
        ...v,
        url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
      })),
    })),
  });
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form data" },
      { status: 400 }
    );
  }

  const title = String(formData.get("title") ?? "").trim();
  const rawBriefJp = String(formData.get("rawBriefJp") ?? "").trim();
  const campaignGoal = String(formData.get("campaignGoal") ?? "").trim() || null;
  const targetUrl = String(formData.get("targetUrl") ?? "").trim() || null;
  const enableUtm = formData.get("enableUtm") !== "false";
  const fitModeRaw = String(formData.get("fitMode") ?? "smart_crop");
  const fitMode: FitMode = FIT_MODES.includes(fitModeRaw as FitMode)
    ? (fitModeRaw as FitMode)
    : "smart_crop";

  const outputLangRaw = String(formData.get("outputLanguage") ?? "auto");
  const outputLanguage: OutputLanguage = OUTPUT_LANGUAGES.includes(
    outputLangRaw as OutputLanguage
  )
    ? (outputLangRaw as OutputLanguage)
    : "auto";
  const tone4E = String(formData.get("tone4E") ?? "").trim() || undefined;
  const captionMode =
    String(formData.get("captionMode") ?? "ai") === "manual" ? "manual" : "ai";
  const manualHashtagsRaw = String(formData.get("manualHashtags") ?? "").trim();
  const manualHashtags = manualHashtagsRaw
    ? manualHashtagsRaw
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`))
    : [];

  let enabledPlatforms: Platform[] = [...PLATFORMS];
  const enabledRaw = formData.get("enabledPlatforms");
  if (typeof enabledRaw === "string" && enabledRaw.trim()) {
    try {
      const parsed = JSON.parse(enabledRaw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((p): p is Platform =>
          PLATFORMS.includes(p as Platform)
        );
        if (valid.length > 0) enabledPlatforms = valid;
      }
    } catch {
      // keep default all platforms
    }
  }

  let platformAngles: Partial<Record<Platform, string>> = {};
  const anglesRaw = formData.get("platformAngles");
  if (typeof anglesRaw === "string" && anglesRaw.trim()) {
    try {
      const parsed = JSON.parse(anglesRaw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") {
        for (const p of PLATFORMS) {
          const val = parsed[p];
          if (typeof val === "string" && val.trim()) {
            platformAngles[p] = val.trim();
          }
        }
      }
    } catch {
      platformAngles = {};
    }
  }

  const files = formData
    .getAll("files")
    .filter((item): item is File => item instanceof File && item.size > 0);

  if (!title || !rawBriefJp) {
    return NextResponse.json(
      { error: "タイトルと日本語ブリーフは必須です。" },
      { status: 400 }
    );
  }

  if (files.length === 0) {
    return NextResponse.json(
      { error: "画像または動画を少なくとも1件アップロードしてください。" },
      { status: 400 }
    );
  }

  const videoFiles = files.filter((f) => f.type.startsWith("video/"));
  const imageFiles = files.filter((f) => f.type.startsWith("image/"));

  if (videoFiles.length > 0 && imageFiles.length > 0) {
    return NextResponse.json(
      { error: "画像と動画は同時に混在させず、どちらか一方をアップロードしてください。" },
      { status: 400 }
    );
  }

  const isVideoCampaign = videoFiles.length > 0;
  if (isVideoCampaign) {
    if (videoFiles.length > 1) {
      return NextResponse.json(
        { error: "動画は1キャンペーンにつき1本までアップロードできます。" },
        { status: 400 }
      );
    }
    const vf = videoFiles[0];
    if (!ALLOWED_VIDEO_TYPES.has(vf.type)) {
      return NextResponse.json(
        { error: `非対応の動画形式です: ${vf.name} (MP4 / MOV / WebM のみ対応)` },
        { status: 400 }
      );
    }
    if (vf.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "動画ファイルは50MB以内にしてください。" },
        { status: 400 }
      );
    }
  } else if (files.length > 10) {
    return NextResponse.json(
      { error: "画像は最大10枚までアップロードできます。" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const campaignId = randomUUID();
  const [{ data: guidelines }, approvedKnowledge] = await Promise.all([
    getBrandGuidelines(),
    getApprovedKnowledgeContext(),
  ]);

  const mediaAssets: MediaAsset[] = [];
  const rawBuffers: { asset: MediaAsset; buffer: Buffer; ext: string }[] = [];
  let focalAiSource: AiSource = "mock";

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const mimeType = file.type || (isVideoCampaign ? "video/mp4" : "image/jpeg");
    if (!mimeType.startsWith("image/") && !mimeType.startsWith("video/")) {
      return NextResponse.json(
        { error: `非対応のファイル形式です: ${file.name}` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = safeExtension(mimeType, file.name);
    const assetId = randomUUID();
    const r2Key = `campaigns/${campaignId}/raw/${i + 1}-${assetId}.${ext}`;

    await saveMediaBuffer(r2Key, buffer, mimeType);

    if (isVideoCampaign) {
      const asset: MediaAsset = {
        id: assetId,
        campaignId,
        r2Key,
        mimeType,
        mediaType: "video",
        width: 1280,
        height: 720,
        sortOrder: i,
        aiFocalX: 0.5,
        aiFocalY: 0.5,
        aiDescriptionJp: "ショート動画 / リール素材",
        createdAt: now,
      };
      mediaAssets.push(asset);
      rawBuffers.push({ asset, buffer, ext });
    } else {
      const meta = await getImageMetadata(buffer);
      let focalX = 0.5;
      let focalY = 0.5;
      let descriptionJp: string | null = null;
      if (captionMode === "ai") {
        const focal = await detectImageFocalPoint({ buffer, mimeType });
        if (focal.aiSource !== "mock") focalAiSource = focal.aiSource;
        focalX = focal.focalX;
        focalY = focal.focalY;
        descriptionJp = focal.descriptionJp;
      }

      const asset: MediaAsset = {
        id: assetId,
        campaignId,
        r2Key,
        mimeType,
        mediaType: "image",
        width: meta.width,
        height: meta.height,
        sortOrder: i,
        aiFocalX: focalX,
        aiFocalY: focalY,
        aiDescriptionJp: descriptionJp,
        createdAt: now,
      };

      mediaAssets.push(asset);
      rawBuffers.push({ asset, buffer, ext });
    }
  }

  const copyResult =
    captionMode === "manual"
      ? {
          results: Object.fromEntries(
            PLATFORMS.map((p) => [
              p,
              { captionJp: rawBriefJp, hashtags: manualHashtags },
            ])
          ) as Record<Platform, { captionJp: string; hashtags: string[] }>,
          aiSource: "mock" as AiSource,
        }
      : await generatePlatformCopies({
          title,
          rawBriefJp,
          campaignGoal: campaignGoal ?? undefined,
          targetUrl: targetUrl ?? undefined,
          enabledPlatforms,
          guidelines,
          outputLanguage,
          platformAngles,
          approvedKnowledge,
          tone4E,
          enableUtm,
          imageDescriptions: isVideoCampaign
            ? ["ショート動画 / リール素材"]
            : mediaAssets
                .map((a) => a.aiDescriptionJp)
                .filter((d): d is string => Boolean(d)),
        });

  const platformPosts: PlatformPost[] = [];
  const mediaVariants: PlatformMediaVariant[] = [];

  for (const platform of PLATFORMS) {
    const postId = randomUUID();
    const generated = copyResult.results[platform];
    const spec = PLATFORM_SPECS[platform];
    const enabled = enabledPlatforms.includes(platform);

    platformPosts.push({
      id: postId,
      campaignId,
      platform,
      enabled,
      generatedCaptionJp: generated.captionJp,
      editedCaptionJp: generated.captionJp,
      hashtags: generated.hashtags,
      scheduledAt: null,
      approvedAt: null,
      publishStatus: "pending",
      externalPostId: null,
      externalPostUrl: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

    const aspectRatio = isVideoCampaign
      ? spec.videoDefaultAspectRatio
      : platform === "x" && rawBuffers.length > 1
        ? "1:1"
        : spec.defaultAspectRatio;

    if (isVideoCampaign) {
      for (let idx = 0; idx < rawBuffers.length; idx++) {
        const { asset, buffer, ext } = rawBuffers[idx];
        const variantId = randomUUID();
        const processedVideo = await processVideoVariant({
          sourceBuffer: buffer,
          sourceExt: ext,
          aspectRatio,
          fitMode,
          focalX: asset.aiFocalX,
          focalY: asset.aiFocalY,
          brandBgHex: guidelines.brandColors.background,
        });

        const processedR2Key = `campaigns/${campaignId}/processed/${platform}/${variantId}-v1.mp4`;
        await saveMediaBuffer(
          processedR2Key,
          processedVideo.buffer,
          processedVideo.contentType
        );

        mediaVariants.push({
          id: variantId,
          platformPostId: postId,
          mediaAssetId: asset.id,
          selected: true,
          fitMode,
          focalX: asset.aiFocalX,
          focalY: asset.aiFocalY,
          aspectRatio,
          processedR2Key,
          sortOrder: idx,
          createdAt: now,
          updatedAt: now,
        });
      }
    } else {
      const processedVariants = await Promise.all(
        rawBuffers.map(async ({ asset, buffer }, idx) => {
          const variantId = randomUUID();
          const processed = await processImageVariant({
            sourceBuffer: buffer,
            aspectRatio,
            fitMode,
            focalX: asset.aiFocalX,
            focalY: asset.aiFocalY,
            brandBgHex: guidelines.brandColors.background,
          });

          const processedR2Key = `campaigns/${campaignId}/processed/${platform}/${variantId}-v1.jpg`;
          await saveMediaBuffer(
            processedR2Key,
            processed.buffer,
            processed.contentType
          );

          return {
            id: variantId,
            platformPostId: postId,
            mediaAssetId: asset.id,
            selected: idx < spec.maxImages,
            fitMode,
            focalX: asset.aiFocalX,
            focalY: asset.aiFocalY,
            aspectRatio,
            processedR2Key,
            sortOrder: idx,
            createdAt: now,
            updatedAt: now,
          } satisfies PlatformMediaVariant;
        })
      );
      mediaVariants.push(...processedVariants);
    }
  }

  const bundle = await saveCampaignBundle({
    campaign: {
      id: campaignId,
      title,
      rawBriefJp,
      campaignGoal,
      targetUrl,
      postType: isVideoCampaign
        ? "video"
        : mediaAssets.length > 1
          ? "carousel"
          : "single_image",
      outputLanguage,
      platformAngles,
      status: "in_review",
      createdBy: null,
      createdAt: now,
      updatedAt: now,
    },
    mediaAssets,
    platformPosts,
    mediaVariants,
  });

  const aiSource =
    captionMode === "manual"
      ? "manual"
      : copyResult.aiSource !== "mock"
        ? copyResult.aiSource
        : focalAiSource;

  return NextResponse.json(
    {
      data: bundle,
      aiSource,
    },
    { status: 201 }
  );
}
