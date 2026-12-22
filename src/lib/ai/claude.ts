import type { Platform } from "@/types/domain";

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
