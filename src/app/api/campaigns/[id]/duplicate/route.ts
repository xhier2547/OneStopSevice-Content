import { NextResponse } from "next/server";
import { duplicateCampaignById } from "@/lib/campaign-store";
import { getMediaUrl } from "@/lib/storage";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const cloned = await duplicateCampaignById(id);

  if (!cloned) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const firstAsset = cloned.mediaAssets[0];
  return NextResponse.json(
    {
      data: {
        id: cloned.campaign.id,
        title: cloned.campaign.title,
        rawBriefJp: cloned.campaign.rawBriefJp,
        status: cloned.campaign.status,
        createdAt: cloned.campaign.createdAt,
        thumbUrl: firstAsset ? getMediaUrl(firstAsset.r2Key) : null,
        mediaCount: cloned.mediaAssets.length,
        posts: cloned.platformPosts.map((p) => ({
          platform: p.platform,
          enabled: p.enabled,
          publishStatus: p.publishStatus,
          scheduledAt: p.scheduledAt ?? null,
        })),
      },
    },
    { status: 201 }
  );
}
