import type { BrandGuidelines, Platform } from "@/types/domain";

export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-6";
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function getClaudeModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;
}

function clamp01(value: unknown, fallback = 0.5): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

function extractJsonObject(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = stripped.indexOf("{");
  const lastBrace = stripped.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return stripped.slice(firstBrace, lastBrace + 1);
  }
  return stripped;
}

function normalizeClaudeMediaType(
  mimeType: string
): "image/jpeg" | "image/png" | "image/webp" | "image/gif" {
  const lower = mimeType.toLowerCase();
  if (lower === "image/png") return "image/png";
  if (lower === "image/webp") return "image/webp";
  if (lower === "image/gif") return "image/gif";
  return "image/jpeg";
}

interface AnthropicResponse {
  content?: { type?: string; text?: string }[];
  error?: { message?: string };
}

export async function detectImageFocalPointWithClaude(params: {
  buffer: Buffer;
  mimeType: string;
}): Promise<{ focalX: number; focalY: number; descriptionJp: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: getClaudeModel(),
      max_tokens: 1024,
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: normalizeClaudeMediaType(params.mimeType),
                data: params.buffer.toString("base64"),
              },
            },
            {
              type: "text",
              text: 'Return ONLY a valid JSON object identifying the most important focal point of this image (face, character, product, headline) with normalized coordinates 0.0-1.0: {"focalX": 0.5, "focalY": 0.4, "descriptionJp": "short 1-sentence description"}',
            },
          ],
        },
      ],
    }),
  });

  const json = (await res.json()) as AnthropicResponse;
  if (!res.ok) {
    throw new Error(
      `Claude Vision API error (${res.status}): ${json.error?.message ?? "Unknown error"}`
    );
  }

  const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(extractJsonObject(text)) as {
    focalX?: number;
    focalY?: number;
    descriptionJp?: string;
  };

  return {
    focalX: clamp01(parsed.focalX, 0.5),
    focalY: clamp01(parsed.focalY, 0.45),
    descriptionJp: parsed.descriptionJp?.trim() || "ビジュアル素材",
  };
}

export async function generatePlatformCopiesWithClaude(params: {
  prompt: string;
  platforms?: Platform[];
}): Promise<Partial<Record<Platform, { captionJp: string; hashtags: string[] }>>> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const targetPlatforms: Platform[] =
    params.platforms && params.platforms.length > 0
      ? params.platforms
      : ["linkedin", "x", "facebook", "instagram"];

  const schemaExample = Object.fromEntries(
    targetPlatforms.map((p) => [p, { captionJp: "...", hashtags: ["#..."] }])
  );

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: getClaudeModel(),
      max_tokens: 8192,
      output_config: { effort: "low" },
      system: `You are a senior social media copywriter. Respond with ONLY a valid JSON object matching this exact structure (no markdown fences, no commentary outside JSON): ${JSON.stringify(schemaExample)}. Inside captionJp, NEVER use raw Markdown syntax (no ###, **, __, ---, backticks, or "* " bullets). Use blank lines between paragraphs and "• " for bullet lists.`,
      messages: [
        {
          role: "user",
          content: params.prompt,
        },
      ],
    }),
  });

  const json = (await res.json()) as AnthropicResponse;
  if (!res.ok) {
    throw new Error(
      `Claude API error (${res.status}): ${json.error?.message ?? "Unknown error"}`
    );
  }

  const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
  return JSON.parse(extractJsonObject(text)) as Partial<
    Record<Platform, { captionJp: string; hashtags: string[] }>
  >;
}

export interface ToneCheckResult {
  score: number;
  summary: string;
  issues: string[];
  improvedCaption: string;
  aiSource: "claude" | "local";
}

export async function checkCopyQualityWithClaude(params: {
  platform: Platform;
  caption: string;
  guidelines: BrandGuidelines;
}): Promise<ToneCheckResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const rule = params.guidelines.platformRules[params.platform];
  const prompt = `Review this ${rule.label} social media caption for "${params.guidelines.brandName}".

Brand core tone rules:
${params.guidelines.coreToneRulesJp}

Platform-specific rules:
- Platform: ${rule.label} (${params.platform})
- Target politeness / keigo level: ${rule.politenessLevel}
- Structure & tone guidance: ${rule.toneInstructionsJp}
- CTA rule: ${rule.ctaRuleJp}

Forbidden NG words:
${params.guidelines.ngWords.join(", ") || "None"}

Caption to review:
"""
${params.caption}
"""

Evaluate:
1. Naturalness (especially for Japanese: avoid stiff/translated 翻訳調 phrasing, ensure natural flow).
2. Keigo / politeness consistency matching the platform rule.
3. NG words or exaggerated claims.
4. Platform formatting fit (X <= 280 weighted chars, LinkedIn/IG strong hook before "See more", no raw clickable URL in IG caption, no raw Markdown syntax like ### or **).

IMPORTANT: Keep "summary", "issues", and "improvedCaption" in the SAME language as the caption being reviewed (do not switch languages). If the caption is already great, return an empty issues array and keep improvedCaption identical to the input.

Return ONLY valid JSON matching:
{"score": 0, "summary": "1-sentence verdict", "issues": ["specific issue 1"], "improvedCaption": "full polished plain-text caption"}`;

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: getClaudeModel(),
      max_tokens: 2048,
      output_config: { effort: "low" },
      system:
        "You are a senior Japanese & multilingual brand editor. Respond with ONLY a valid JSON object (no markdown fences, no commentary).",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  const json = (await res.json()) as AnthropicResponse;
  if (!res.ok) {
    throw new Error(
      `Claude Tone Check error (${res.status}): ${json.error?.message ?? "Unknown error"}`
    );
  }

  const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(extractJsonObject(text)) as {
    score?: number;
    summary?: string;
    issues?: unknown;
    improvedCaption?: string;
  };

  const scoreNum = Number(parsed.score);
  const clampedScore = Number.isFinite(scoreNum)
    ? Math.max(0, Math.min(100, Math.round(scoreNum)))
    : 80;

  return {
    score: clampedScore,
    summary: parsed.summary?.trim() || "Review complete.",
    issues: Array.isArray(parsed.issues)
      ? parsed.issues
          .map((item) => String(item).trim())
          .filter(Boolean)
          .slice(0, 6)
      : [],
    improvedCaption:
      typeof parsed.improvedCaption === "string" && parsed.improvedCaption.trim()
        ? parsed.improvedCaption.trim()
        : params.caption.trim(),
    aiSource: "claude",
  };
}

export interface HookVariant {
  style: string;
  text: string;
}

export interface HookVariantsResult {
  hooks: HookVariant[];
  aiSource: "claude" | "local";
}

export async function generateHookVariantsWithClaude(params: {
  platform: Platform;
  caption: string;
  guidelines: BrandGuidelines;
  tone4E?: string;
}): Promise<HookVariantsResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const rule = params.guidelines.platformRules[params.platform];
  const toneLine = params.tone4E?.trim()
    ? `\n- 4E Content Tone: ${params.tone4E.trim()}`
    : "";

  const prompt = `Write 3 scroll-stopping opening hook variants (1–2 short lines each) for this ${rule.label} post.

Rules:
- Brand: ${params.guidelines.brandName}
- Politeness / keigo level: ${rule.politenessLevel}
- Forbidden NG words: ${params.guidelines.ngWords.join(", ") || "None"}${toneLine}
- Language: Keep ALL hook texts in the SAME language as the caption below.
- Do NOT use raw Markdown syntax (no **, ###, backticks).

Current caption:
"""
${params.caption}
"""

Return ONLY valid JSON matching:
{"hooks": [{"style": "Question", "text": "..."}, {"style": "Metric / Impact", "text": "..."}, {"style": "Sharp Insight", "text": "..."}]}`;

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: getClaudeModel(),
      max_tokens: 1024,
      output_config: { effort: "low" },
      system:
        "You are a senior Japanese & multilingual social media copywriter specializing in high-retention opening hooks. Respond with ONLY a valid JSON object (no markdown fences, no commentary).",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  const json = (await res.json()) as AnthropicResponse;
  if (!res.ok) {
    throw new Error(
      `Claude Hook Variants error (${res.status}): ${json.error?.message ?? "Unknown error"}`
    );
  }

  const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(extractJsonObject(text)) as {
    hooks?: unknown;
  };

  const hooks: HookVariant[] = Array.isArray(parsed.hooks)
    ? parsed.hooks
        .map((item) => {
          const obj = item as { style?: unknown; text?: unknown };
          return {
            style: typeof obj?.style === "string" ? obj.style.trim() : "Hook",
            text: typeof obj?.text === "string" ? obj.text.trim() : "",
          };
        })
        .filter((h) => h.text.length > 0)
        .slice(0, 3)
    : [];

  return {
    hooks,
    aiSource: "claude",
  };
}
