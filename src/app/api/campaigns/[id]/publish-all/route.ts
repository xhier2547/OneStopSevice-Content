import { NextResponse } from "next/server";
import { getCampaignById } from "@/lib/campaign-store";
import { publishPlatformPost } from "@/lib/publishers";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  let publishedCount = 0;
  let failedCount = 0;

  for (const post of bundle.platformPosts) {
    if (!post.enabled || post.publishStatus === "published") continue;
    const out = await publishPlatformPost({
      campaignId: id,
      platform: post.platform,
    });
    if (out?.result.ok) publishedCount++;
    else failedCount++;
  }

  const updated = await getCampaignById(id);
  if (!updated) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: updated.platformPosts,
    campaignStatus: updated.campaign.status,
    publishedCount,
    failedCount,
  });
}
