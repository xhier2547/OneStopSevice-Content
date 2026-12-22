import { NextResponse } from "next/server";
import { z } from "zod";
import { PLATFORMS, type Platform } from "@/types/domain";
import { encryptToken } from "@/lib/crypto";
import {
  disconnectPlatform,
  toSafeConnection,
  upsertConnection,
} from "@/lib/publish-store";

const putConnectionSchema = z.object({
  accountType: z.enum(["personal_test", "company", "sandbox"]),
  accountName: z.string().min(1, "アカウント名を入力してください"),
  externalAccountId: z.string().nullable().optional(),
  accessToken: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = putConnectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { accountType, accountName, externalAccountId, accessToken, expiresAt } =
    parsed.data;

  const patch: Parameters<typeof upsertConnection>[1] = {
    status: "connected",
    accountType,
    accountName: accountName.trim(),
    externalAccountId: externalAccountId?.trim() || null,
    expiresAt: expiresAt || null,
  };

  if (accessToken && accessToken.trim()) {
    patch.accessTokenEnc = encryptToken(accessToken.trim());
  }

  const saved = await upsertConnection(platform as Platform, patch);
  return NextResponse.json({ data: toSafeConnection(saved) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  if (!PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  const updated = await disconnectPlatform(platform as Platform);
  return NextResponse.json({ data: toSafeConnection(updated) });
}
