import { NextResponse } from "next/server";
import { z } from "zod";
import { PLATFORMS, PUBLISH_STATUSES, type Platform } from "@/types/domain";
import { updatePlatformPost } from "@/lib/campaign-store";

const patchPostSchema = z.object({
  editedCaptionJp: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
  scheduledAt: z.string().nullable().optional(),
  approvedAt: z.string().nullable().optional(),
  publishStatus: z.enum(PUBLISH_STATUSES).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; platform: string }> }
) {
  const { id, platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await updatePlatformPost(id, platform as Platform, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: updated.post,
    campaignStatus: updated.campaignStatus,
  });
}
