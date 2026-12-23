import { NextResponse } from "next/server";
import { z } from "zod";
import { getClaudeModel, isClaudeConfigured } from "@/lib/ai/claude";
import { TONE_4E_MODES, type Tone4EMode } from "@/lib/japanese-marketing";
import { fetchAndExtractUrl } from "@/lib/url-extractor";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

const fromUrlBodySchema = z.object({
  url: z.string().trim().min(5).max(2000),
  language: z.enum(["auto", "ja", "th", "en"]).optional(),
});

interface AnthropicResponse {
  content?: { type?: string; text?: string }[];
  error?: { message?: string };
}

interface DistilledBrief {
  title: string;
  rawBriefJp: string;
  campaignGoal: string;
  tone4E: Tone4EMode | "";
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

function normalizeTone4E(value: unknown): Tone4EMode | "" {
  if (typeof value !== "string") return "";
  const lower = value.trim().toLowerCase();
  return (TONE_4E_MODES as readonly string[]).includes(lower)
    ? (lower as Tone4EMode)
    : "";
}

function buildLanguageInstruction(
  language: "auto" | "ja" | "th" | "en"
): string {
  if (language === "ja") return "Write all output fields in natural Japanese.";
  if (language === "th") return "Write all output fields in natural Thai.";
  if (language === "en") return "Write all output fields in natural English.";
  return "Detect the primary language of the source page and write all output fields in that same language.";
}

async function distillBriefWithClaude(params: {
  url: string;
  title: string;
  description: string;
  bodyText: string;
  language: "auto" | "ja" | "th" | "en";
}): Promise<DistilledBrief> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const prompt = [
    "You are a marketing strategist distilling a web page into a concise social media campaign brief.",
    buildLanguageInstruction(params.language),
    "Return ONLY a valid JSON object with the exact shape:",
    '{"title": "short campaign title (max 80 chars)", "rawBriefJp": "concise 2-4 sentence campaign brief summarizing the key message, value, and highlights", "campaignGoal": "short marketing goal (max 60 chars)", "tone4E": "educate|entertain|empower|engage"}',
    "",
    `Source URL: ${params.url}`,
    `Page Title: ${params.title || "(none)"}`,
    `Meta Description: ${params.description || "(none)"}`,
    `Body Excerpt: ${params.bodyText || "(none)"}`,
  ].join("\n");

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
          content: prompt,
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
  const parsed = JSON.parse(extractJsonObject(text)) as Record<string, unknown>;

  return {
    title:
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : params.title,
    rawBriefJp:
      typeof parsed.rawBriefJp === "string" && parsed.rawBriefJp.trim()
        ? parsed.rawBriefJp.trim()
        : params.description || params.bodyText.slice(0, 600),
    campaignGoal:
      typeof parsed.campaignGoal === "string"
        ? parsed.campaignGoal.trim()
        : "",
    tone4E: normalizeTone4E(parsed.tone4E),
  };
}

function buildLocalFallback(extracted: {
  title: string;
  description: string;
  bodyText: string;
}): DistilledBrief {
  const parts: string[] = [];
  if (extracted.description) {
    parts.push(extracted.description.trim());
  }
  const snippet = extracted.bodyText.trim().slice(0, 600);
  if (snippet && !extracted.description.includes(snippet)) {
    parts.push(snippet);
  }

  return {
    title: extracted.title || "Imported Campaign Brief",
    rawBriefJp: parts.join("\n\n").trim(),
    campaignGoal: "",
    tone4E: "",
  };
}

function isClientUrlError(message: string): boolean {
  return (
    message.includes("Invalid URL") ||
    message.includes("Blocked URL protocol") ||
    message.includes("Blocked internal hostname") ||
    message.includes("Blocked private IPv4") ||
    message.includes("SSRF protection")
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = fromUrlBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  let extracted;
  try {
    extracted = await fetchAndExtractUrl(parsed.data.url);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch target URL.";
    const status = isClientUrlError(message) ? 400 : 502;
    return NextResponse.json({ error: message }, { status });
  }

  const language = parsed.data.language ?? "auto";
  let distilled: DistilledBrief;
  let aiSource: "claude" | "local" = "local";

  if (isClaudeConfigured()) {
    try {
      distilled = await distillBriefWithClaude({
        url: extracted.url,
        title: extracted.title,
        description: extracted.description,
        bodyText: extracted.bodyText,
        language,
      });
      aiSource = "claude";
    } catch {
      distilled = buildLocalFallback(extracted);
      aiSource = "local";
    }
  } else {
    distilled = buildLocalFallback(extracted);
    aiSource = "local";
  }

  return NextResponse.json({
    data: {
      title: distilled.title,
      rawBriefJp: distilled.rawBriefJp,
      campaignGoal: distilled.campaignGoal,
      targetUrl: extracted.url,
      tone4E: distilled.tone4E,
      aiSource,
    },
  });
}
