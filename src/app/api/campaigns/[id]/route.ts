import { NextResponse } from "next/server";
import { z } from "zod";
import { OUTPUT_LANGUAGES } from "@/types/domain";
import { getBrandGuidelines } from "@/lib/brand-store";
import { getApprovedKnowledgeContext } from "@/lib/knowledge-store";
import {
  deleteCampaignById,
  getCampaignById,
  updateCampaignBrief,
  updatePlatformPost,
} from "@/lib/campaign-store";
import { generatePlatformCopies } from "@/lib/ai/gemini";
import { getMediaUrl } from "@/lib/storage";

const patchBriefSchema = z.object({
  title: z.string().min(1).optional(),
  rawBriefJp: z.string().min(1).optional(),
  campaignGoal: z.string().nullable().optional(),
  targetUrl: z.string().nullable().optional(),
  outputLanguage: z.enum(OUTPUT_LANGUAGES).optional(),
  platformAngles: z.record(z.string(), z.string()).optional(),
  regenerateAll: z.boolean().optional(),
});

function hydrateBundle(bundle: NonNullable<Awaited<ReturnType<typeof getCampaignById>>>) {
  return {
    ...bundle,
    mediaAssets: bundle.mediaAssets.map((a) => ({ ...a, url: getMediaUrl(a.r2Key) })),
    mediaVariants: bundle.mediaVariants.map((v) => ({
      ...v,
      url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
    })),
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({ data: hydrateBundle(bundle) });
}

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

  const parsed = patchBriefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { regenerateAll, ...briefPatch } = parsed.data;
  const updated = await updateCampaignBrief(id, briefPatch);
  if (!updated) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (!regenerateAll) {
    return NextResponse.json({ data: hydrateBundle(updated) });
  }

  const enabledPlatforms = updated.platformPosts
    .filter((p) => p.enabled)
    .map((p) => p.platform);

  const targets =
    enabledPlatforms.length > 0
      ? enabledPlatforms
      : updated.platformPosts.map((p) => p.platform);

  const [{ data: guidelines }, approvedKnowledge] = await Promise.all([
    getBrandGuidelines(),
    getApprovedKnowledgeContext(),
  ]);
  const copyResult = await generatePlatformCopies({
    title: updated.campaign.title,
    rawBriefJp: updated.campaign.rawBriefJp,
    campaignGoal: updated.campaign.campaignGoal ?? undefined,
    targetUrl: updated.campaign.targetUrl ?? undefined,
    enabledPlatforms: targets,
    guidelines,
    outputLanguage: updated.campaign.outputLanguage ?? "auto",
    platformAngles: updated.campaign.platformAngles,
    approvedKnowledge,
    imageDescriptions: updated.mediaAssets
      .map((a) => a.aiDescriptionJp)
      .filter((d): d is string => Boolean(d)),
  });

  for (const platform of targets) {
    const generated = copyResult.results[platform];
    if (!generated) continue;
    await updatePlatformPost(id, platform, {
      generatedCaptionJp: generated.captionJp,
      editedCaptionJp: generated.captionJp,
      hashtags: generated.hashtags,
      publishStatus: "pending",
      approvedAt: null,
    });
  }

  const refreshed = await getCampaignById(id);
  if (!refreshed) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: hydrateBundle(refreshed),
    aiSource: copyResult.aiSource,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteCampaignById(id);
  if (!deleted) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
