import { NextResponse } from "next/server";
import { getCampaignById } from "@/lib/campaign-store";
import { readMediaBuffer } from "@/lib/storage";

function toSafeSlug(input: string): string {
  const ascii = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return ascii || "campaign";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; variantId: string }> }
) {
  const { id, variantId } = await context.params;

  const bundle = await getCampaignById(id);
  if (!bundle) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const variant = bundle.mediaVariants.find((v) => v.id === variantId);
  if (!variant || !variant.processedR2Key) {
    return NextResponse.json(
      { error: "Processed media variant not found" },
      { status: 404 }
    );
  }

  const post = bundle.platformPosts.find((p) => p.id === variant.platformPostId);
  const platformSlug = post?.platform ?? "sns";
  const isVideo =
    variant.processedR2Key.toLowerCase().endsWith(".mp4") ||
    variant.processedR2Key.toLowerCase().endsWith(".mov");
  const ext = isVideo ? "mp4" : "jpg";
  const contentType = isVideo ? "video/mp4" : "image/jpeg";

  const campaignSlug = toSafeSlug(bundle.campaign.title);
  const ratioSlug = variant.aspectRatio.replace(/[^a-zA-Z0-9]+/g, "x");
  const fitSlug = variant.fitMode.replace(/[^a-zA-Z0-9]+/g, "-");
  const filename = `${campaignSlug}-${platformSlug}-${ratioSlug}-${fitSlug}.${ext}`;

  try {
    const buffer = await readMediaBuffer(variant.processedR2Key);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to read processed media file" },
      { status: 500 }
    );
  }
}
