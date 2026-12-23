import { NextResponse } from "next/server";
import { z } from "zod";
import {
  generateHookVariantsWithClaude,
  isClaudeConfigured,
  type HookVariantsResult,
} from "@/lib/ai/claude";
import { getBrandGuidelines } from "@/lib/brand-store";
import { PLATFORMS, type Platform } from "@/types/domain";

const bodySchema = z.object({
  caption: z.string().trim().min(5).max(6000),
  tone4E: z.string().optional(),
});

function extractFirstMeaningfulLine(caption: string): string {
  const lines = caption
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter((line) => line.length >= 6 && !line.endsWith(":"));
  const raw = lines[0] ?? caption.trim();
  const compact = raw.replace(/\s+/g, " ");
  return compact.length > 90 ? `${compact.slice(0, 89).trimEnd()}…` : compact;
}

function buildLocalHooks(caption: string): HookVariantsResult {
  const base = extractFirstMeaningfulLine(caption);
  const thaiCount = (caption.match(/[\u0E00-\u0E7F]/g) ?? []).length;
  const kanaCount = (caption.match(/[\u3040-\u309F\u30A0-\u30FF]/g) ?? []).length;
  const isJa = kanaCount > 0 && kanaCount >= thaiCount;
  const isTh = thaiCount > 0 && thaiCount > kanaCount;

  if (isJa) {
    return {
      hooks: [
        {
          style: "Question",
          text: `「${base}」—— もし今のやり方を見直すなら、まずどこから始めますか？`,
        },
        {
          style: "Metric / Impact",
          text: `まず結論から：${base}`,
        },
        {
          style: "Sharp Insight",
          text: `意外と見落とされがちですが、成果を左右するのはこの一点です。${base}`,
        },
      ],
      aiSource: "local",
    };
  }

  if (isTh) {
    return {
      hooks: [
        {
          style: "Question",
          text: `เคยสงสัยไหมครับว่า "${base}" ส่งผลต่อผลลัพธ์จริงมากแค่ไหน?`,
        },
        {
          style: "Metric / Impact",
          text: `สรุปประเด็นสำคัญก่อนเลย: ${base}`,
        },
        {
          style: "Sharp Insight",
          text: `จุดเล็กๆ ที่หลายคนมองข้าม แต่มักสร้างความแตกต่างได้ชัดเจนที่สุด — ${base}`,
        },
      ],
      aiSource: "local",
    };
  }

  return {
    hooks: [
      {
        style: "Question",
        text: `What if "${base}" was the one change that moved the needle?`,
      },
      {
        style: "Metric / Impact",
        text: `The short version: ${base}`,
      },
      {
        style: "Sharp Insight",
        text: `Most teams overlook this one detail: ${base}`,
      },
    ],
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
      const result = await generateHookVariantsWithClaude({
        platform: targetPlatform,
        caption: parsed.data.caption,
        guidelines,
        tone4E: parsed.data.tone4E,
      });
      return NextResponse.json({ data: result });
    } catch (err) {
      console.warn("[hooks] Claude fallback:", err);
    }
  }

  return NextResponse.json({ data: buildLocalHooks(parsed.data.caption) });
}
