import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkCopyQualityWithClaude,
  isClaudeConfigured,
  type ToneCheckResult,
} from "@/lib/ai/claude";
import { getBrandGuidelines } from "@/lib/brand-store";
import { countXWeightedChars, findNgWords, X_MAX_WEIGHT } from "@/lib/x-text";
import {
  PLATFORMS,
  type BrandGuidelines,
  type Platform,
} from "@/types/domain";

const bodySchema = z.object({
  caption: z.string().trim().min(1).max(6000),
});

function runLocalToneCheck(
  platform: Platform,
  caption: string,
  guidelines: BrandGuidelines
): ToneCheckResult {
  const issues: string[] = [];
  let score = 95;

  const ngMatches = findNgWords(caption, guidelines.ngWords);
  if (ngMatches.length > 0) {
    issues.push(`NGワード検出 / NG words found: ${ngMatches.join(", ")}`);
    score -= Math.min(35, ngMatches.length * 15);
  }

  if (platform === "x") {
    const weight = countXWeightedChars(caption);
    if (weight > X_MAX_WEIGHT) {
      issues.push(
        `X文字数オーバー (${weight}/${X_MAX_WEIGHT}) — 短く調整してください。`
      );
      score -= 25;
    }
  }

  if (/(^|\n)\s*#{1,6}\s+|\*\*[^*]+\*\*/.test(caption)) {
    issues.push(
      "Markdown記号 (### / **) が含まれています。SNS向けにプレーンテキストへ整えてください。"
    );
    score -= 15;
  }

  if (platform === "instagram" && /https?:\/\/\S+/i.test(caption)) {
    issues.push(
      "Instagram本文内のURLはクリックできません。「プロフィールのリンクから」等への誘導を推奨します。"
    );
    score -= 15;
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const summary =
    issues.length === 0
      ? "基本ルールチェックをクリアしました（Claude API未接続のためローカル判定）。"
      : `${issues.length}件の確認ポイントが見つかりました（ローカル判定）。`;

  return {
    score: clampedScore,
    summary,
    issues,
    improvedCaption: caption,
    aiSource: "local",
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; platform: string }> }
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

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const targetPlatform = platform as Platform;
  const { data: guidelines } = await getBrandGuidelines();

  if (isClaudeConfigured()) {
    try {
      const result = await checkCopyQualityWithClaude({
        platform: targetPlatform,
        caption: parsed.data.caption,
        guidelines,
      });
      return NextResponse.json({ data: result });
    } catch (err) {
      console.warn("[tone-check] Claude fallback:", err);
    }
  }

  const fallback = runLocalToneCheck(
    targetPlatform,
    parsed.data.caption,
    guidelines
  );
  return NextResponse.json({ data: fallback });
}
