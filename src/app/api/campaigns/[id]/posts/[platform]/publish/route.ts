import { NextResponse } from "next/server";
import { z } from "zod";
import { PLATFORMS, type Platform } from "@/types/domain";
import { publishPlatformPost } from "@/lib/publishers";

const publishBodySchema = z.object({
  simulateFailure: z.boolean().optional(),
  mode: z.enum(["dry_run", "live"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; platform: string }> }
) {
  const { id, platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  let simulateFailure = false;
  let modeOverride: "dry_run" | "live" | undefined;
  try {
    const body = await request.json();
    const parsed = publishBodySchema.safeParse(body);
    if (parsed.success) {
      if (parsed.data.simulateFailure) simulateFailure = true;
      modeOverride = parsed.data.mode;
    }
  } catch {
    // empty body is fine
  }

  const out = await publishPlatformPost({
    campaignId: id,
    platform: platform as Platform,
    simulateFailure,
    modeOverride,
  });

  if (!out) {
    return NextResponse.json(
      { error: "Campaign or platform post not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    data: out.post,
    campaignStatus: out.campaignStatus,
    result: out.result,
    log: out.log,
  });
}
