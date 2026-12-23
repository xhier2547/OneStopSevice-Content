import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit-store";
import { PLATFORMS, PUBLISH_STATUSES, type Platform } from "@/types/domain";
import { updatePlatformPost } from "@/lib/campaign-store";
import {
  createServerSupabaseClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

const patchPostSchema = z.object({
  editedCaptionJp: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
  scheduledAt: z.string().nullable().optional(),
  approvedAt: z.string().nullable().optional(),
  approvedBy: z.string().max(200).nullable().optional(),
  reviewNotes: z.string().max(2000).nullable().optional(),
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

  const patch = { ...parsed.data };

  if (patch.publishStatus === "approved" && patch.approvedBy === undefined) {
    if (isSupabaseServerConfigured()) {
      try {
        const sb = await createServerSupabaseClient();
        const {
          data: { user },
        } = await sb.auth.getUser();
        if (user?.email) {
          patch.approvedBy = user.email;
        }
      } catch {
        // Ignore if session cannot be read
      }
    }
  }

  const updated = await updatePlatformPost(id, platform as Platform, patch);
  if (!updated) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  if (patch.publishStatus === "approved") {
    await recordAuditLog({
      actor: patch.approvedBy ?? "team",
      action: "post.approved",
      targetType: "platform_post",
      targetId: `${id}:${platform}`,
      summary: `Approved ${platform} post for campaign ${id}`,
    });
  }

  return NextResponse.json({
    data: updated.post,
    campaignStatus: updated.campaignStatus,
  });
}
