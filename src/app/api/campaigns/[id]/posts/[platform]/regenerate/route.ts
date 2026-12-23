import { NextResponse } from "next/server";
import { z } from "zod";
import { PLATFORMS, type Platform } from "@/types/domain";
import { getBrandGuidelines } from "@/lib/brand-store";
import { getApprovedKnowledgeContext } from "@/lib/knowledge-store";
import { getCampaignById, updatePlatformPost } from "@/lib/campaign-store";
import { generatePlatformCopies } from "@/lib/ai/gemini";

const regenerateSchema = z.object({
  instruction: z.string().max(500).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; platform: string }> }
) {
  const { id, platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  let instruction: string | undefined;
  try {
    const body = await request.json();
    const parsed = regenerateSchema.safeParse(body);
    if (parsed.success) {
      instruction = parsed.data.instruction;
    }
  } catch {
    // empty body is allowed
  }

  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const [{ data: guidelines }, approvedKnowledge] = await Promise.all([
    getBrandGuidelines(),
    getApprovedKnowledgeContext(),
  ]);
  const targetPlatform = platform as Platform;
  const copyResult = await generatePlatformCopies({
    title: bundle.campaign.title,
    rawBriefJp: bundle.campaign.rawBriefJp,
    campaignGoal: bundle.campaign.campaignGoal ?? undefined,
    targetUrl: bundle.campaign.targetUrl ?? undefined,
    enabledPlatforms: [targetPlatform],
    guidelines,
    outputLanguage: bundle.campaign.outputLanguage ?? "auto",
    platformAngles: bundle.campaign.platformAngles,
    approvedKnowledge,
    imageDescriptions: bundle.mediaAssets
      .map((a) => a.aiDescriptionJp)
      .filter((d): d is string => Boolean(d)),
    customInstruction: instruction,
  });

  const generated = copyResult.results[targetPlatform];
  const updated = await updatePlatformPost(id, targetPlatform, {
    generatedCaptionJp: generated.captionJp,
    editedCaptionJp: generated.captionJp,
    hashtags: generated.hashtags,
    publishStatus: "pending",
    approvedAt: null,
  });

  if (!updated) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: updated.post,
    campaignStatus: updated.campaignStatus,
    aiSource: copyResult.aiSource,
  });
}
