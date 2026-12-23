import { NextResponse } from "next/server";
import { refreshPlatformToken } from "@/lib/oauth-refresh";
import { PLATFORMS, type Platform } from "@/types/domain";

export async function POST(
  _request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  const outcome = await refreshPlatformToken(platform as Platform, true);
  if (outcome.status === "error") {
    return NextResponse.json(
      { error: outcome.message ?? "Failed to refresh token", data: outcome },
      { status: 400 }
    );
  }

  return NextResponse.json({ data: outcome });
}
