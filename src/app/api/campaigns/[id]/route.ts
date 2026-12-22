import { NextResponse } from "next/server";
import { deleteCampaignById, getCampaignById } from "@/lib/campaign-store";
import { getMediaUrl } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: {
      ...bundle,
      mediaAssets: bundle.mediaAssets.map((a) => ({ ...a, url: getMediaUrl(a.r2Key) })),
      mediaVariants: bundle.mediaVariants.map((v) => ({
        ...v,
        url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
      })),
    },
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
