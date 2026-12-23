import { GoogleGenAI, Type } from "@google/genai";
import {
  PLATFORMS,
  type BrandGuidelines,
  type OutputLanguage,
  type Platform,
} from "@/types/domain";
import { countXWeightedChars, X_MAX_WEIGHT } from "@/lib/x-text";
import { TONE_4E_OPTIONS } from "@/lib/japanese-marketing";
import { buildUtmUrl } from "@/lib/utm";
import {
  detectImageFocalPointWithClaude,
  generatePlatformCopiesWithClaude,
  getClaudeModel,
  isClaudeConfigured,
} from "@/lib/ai/claude";

const GEMINI_MODEL = "gemini-2.5-flash";

export type ResolvedLanguage = "ja" | "th" | "en";
export type AiSource = "claude" | "gemini" | "mock";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getActiveAiProvider(): { provider: AiSource; label: string } {
  if (isClaudeConfigured()) {
    return { provider: "claude", label: `Claude (${getClaudeModel()})` };
  }
  if (isGeminiConfigured()) {
    return { provider: "gemini", label: `Gemini (${GEMINI_MODEL})` };
  }
  return { provider: "mock", label: "Local Fallback" };
}

function clamp01(value: unknown, fallback = 0.5): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

export function detectBriefLanguage(text: string): ResolvedLanguage {
  const thaiCount = (text.match(/[\u0E00-\u0E7F]/g) ?? []).length;
  const kanaCount = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) ?? []).length;

  // Prefer Thai if substantial Thai prose is present (even if a Japanese term/name is quoted)
  if (thaiCount >= 10 && thaiCount >= kanaCount) return "th";
  if (kanaCount > 0) return "ja";
  if (thaiCount > 0) return "th";
  return "en";
}

export function resolveOutputLanguage(
  requested: OutputLanguage | undefined,
  briefText: string
): ResolvedLanguage {
  if (requested === "ja" || requested === "th" || requested === "en") {
    return requested;
  }
  return detectBriefLanguage(briefText);
}

/**
 * Converts Markdown syntax (###, **, *, ---, backticks) into clean, readable
 * plain text suitable for LinkedIn / X / Facebook / Instagram while preserving line breaks.
 */
export function cleanMarkdownForSocial(text: string): string {
  if (!text) return "";

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // Remove horizontal rules (---, ***, ___)
    if (/^[-*_]{3,}$/.test(trimmed)) {
      cleanedLines.push("");
      continue;
    }

    let line = rawLine.replace(/[ \t]+$/g, "");

    // Convert Markdown headings (### Heading -> clean heading)
    const headingMatch = line.match(/^\s*#{1,6}\s+(.+)$/);
    if (headingMatch) {
      line = headingMatch[1].trim();
    }

    // Convert Markdown bullets (* item / - item / + item -> • item)
    line = line.replace(/^\s*[-*+]\s+/, "• ");

    // Strip inline Markdown emphasis & code without collapsing newlines
    line = line
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/__([^_\n]+)__/g, "$1")
      .replace(/\*([^*\n]+)\*/g, "$1")
      .replace(/`([^`\n]+)`/g, "$1");

    // Trim excess horizontal whitespace inside the line (keeping indentation clean)
    line = line.replace(/[ \t]{2,}/g, " ").trim();

    cleanedLines.push(line);
  }

  return cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripNgWords(text: string, ngWords: string[]): string {
  let result = text;
  for (const raw of ngWords) {
    const word = raw.trim();
    if (!word) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "gi"), "");
  }
  // Only collapse horizontal spaces/tabs so paragraph line breaks stay intact
  return result
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts a concise, scannable social summary from a longer brief
 * (preserving clean paragraphs and bullet points without dumping raw walls of text).
 */
function summarizeForSocial(
  cleaned: string,
  maxChars: number,
  maxBullets: number
): string {
  const lines = cleaned.split("\n");
  const blocks: string[] = [];
  let bulletCount = 0;
  let totalLen = 0;

  for (const line of lines) {
    if (!line.trim()) {
      if (blocks.length > 0 && blocks[blocks.length - 1] !== "") {
        blocks.push("");
      }
      continue;
    }

    const isBullet = line.startsWith("• ");
    if (isBullet) {
      if (bulletCount >= maxBullets) continue;
      bulletCount++;
    }

    const projected = totalLen + line.length + 1;
    if (projected > maxChars && blocks.length > 0) {
      break;
    }

    blocks.push(line);
    totalLen = projected;
  }

  while (blocks.length > 0 && blocks[blocks.length - 1] === "") {
    blocks.pop();
  }

  return blocks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function firstMeaningfulLine(cleaned: string): string {
  const lines = cleaned
    .split("\n")
    .map((l) => l.replace(/^•\s*/, "").trim())
    .filter((l) => l.length >= 8 && !l.endsWith(":"));
  return lines[0] ?? cleaned.split("\n")[0]?.trim() ?? "";
}

function fitToXWeight(text: string, suffix: string): string {
  const cleanSuffix = suffix.trim();
  const full = cleanSuffix ? `${text}\n\n${cleanSuffix}` : text;
  if (countXWeightedChars(full) <= X_MAX_WEIGHT) return full;

  const chars = Array.from(text);
  while (chars.length > 0) {
    chars.pop();
    const candidate = cleanSuffix
      ? `${chars.join("").trimEnd()}…\n\n${cleanSuffix}`
      : `${chars.join("").trimEnd()}…`;
    if (countXWeightedChars(candidate) <= X_MAX_WEIGHT) return candidate;
  }

  return cleanSuffix.slice(0, 100);
}

export async function detectImageFocalPoint(params: {
  buffer: Buffer;
  mimeType: string;
}): Promise<{
  focalX: number;
  focalY: number;
  descriptionJp: string;
  aiSource: AiSource;
}> {
  // 1. Prefer Claude Vision when ANTHROPIC_API_KEY is configured
  if (isClaudeConfigured()) {
    try {
      const result = await detectImageFocalPointWithClaude(params);
      return { ...result, aiSource: "claude" };
    } catch (err) {
      console.warn("[claude] detectImageFocalPoint fallback:", err);
    }
  }

  // 2. Fallback to Gemini Vision when GEMINI_API_KEY is configured
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      focalX: 0.5,
      focalY: 0.45,
      descriptionJp: "アップロードされたビジュアル素材（ローカルフォールバック解析）",
      aiSource: "mock",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        "この画像の最も重要な被写体・注目ポイント（人物の顔、プロダクト、タイポグラフィなど）の正規化座標 (focalX, focalY: 0.0〜1.0) と、1文の簡潔な日本語説明 (descriptionJp) をJSONで返してください。",
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.buffer.toString("base64"),
          },
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            focalX: { type: Type.NUMBER },
            focalY: { type: Type.NUMBER },
            descriptionJp: { type: Type.STRING },
          },
          required: ["focalX", "focalY", "descriptionJp"],
        },
      },
    });

    const parsed = JSON.parse(response.text ?? "{}") as {
      focalX?: number;
      focalY?: number;
      descriptionJp?: string;
    };

    return {
      focalX: clamp01(parsed.focalX, 0.5),
      focalY: clamp01(parsed.focalY, 0.45),
      descriptionJp: parsed.descriptionJp?.trim() || "ビジュアル素材",
      aiSource: "gemini",
    };
  } catch (err) {
    console.warn("[gemini] detectImageFocalPoint fallback:", err);
    return {
      focalX: 0.5,
      focalY: 0.45,
      descriptionJp: "アップロードされたビジュアル素材（フォールバック）",
      aiSource: "mock",
    };
  }
}

function buildMockCopies(params: {
  title: string;
  rawBriefJp: string;
  campaignGoal?: string;
  targetUrl?: string;
  guidelines: BrandGuidelines;
  customInstruction?: string;
  resolvedLang: ResolvedLanguage;
}): Record<Platform, { captionJp: string; hashtags: string[] }> {
  const cleanedBrief = cleanMarkdownForSocial(
    stripNgWords(params.rawBriefJp, params.guidelines.ngWords)
  );
  const title = cleanMarkdownForSocial(
    stripNgWords(params.title, params.guidelines.ngWords)
  );
  const url = params.targetUrl?.trim();
  const note = params.customInstruction?.trim()
    ? params.resolvedLang === "th"
      ? `\n(หมายเหตุการปรับแก้: ${params.customInstruction.trim()})`
      : params.resolvedLang === "en"
        ? `\n(Adjustment note: ${params.customInstruction.trim()})`
        : `\n（調整指示: ${params.customInstruction.trim()}）`
    : "";

  const liSummary = summarizeForSocial(cleanedBrief, 420, 4);
  const fbSummary = summarizeForSocial(cleanedBrief, 360, 4);
  const igSummary = summarizeForSocial(cleanedBrief, 240, 3);
  const xLead = firstMeaningfulLine(cleanedBrief);

  if (params.resolvedLang === "th") {
    const liTags = ["#UIUX", "#DesignReview", "#Creative", "#altdesignoffice"];
    const xTags = ["#DesignReview", "#UIUX"];
    const fbTags = ["#รีวิวงานดีไซน์", "#altdesignoffice", "#DigitalArt"];
    const igTags = [
      "#รีวิวภาพ",
      "#designreview",
      "#illustration",
      "#creative",
      "#altdesignoffice",
    ];

    const linkedinCaption =
      [
        title,
        liSummary,
        url
          ? `ดูรายละเอียดเพิ่มเติมได้ที่:\n${url}\n\nคุณมีความคิดเห็นหรือมุมมองต่อผลงานชิ้นนี้อย่างไรบ้างครับ?`
          : "คุณมีความคิดเห็นหรือมุมมองต่อผลงานชิ้นนี้อย่างไรบ้างครับ?",
      ].join("\n\n") + note;

    const xSuffixParts: string[] = [];
    if (url) xSuffixParts.push(url);
    xSuffixParts.push(xTags.join(" "));
    const xCaption = fitToXWeight(
      `${title}\n${xLead}`,
      xSuffixParts.join("\n")
    );

    const facebookCaption =
      [
        `✨ ${title}`,
        fbSummary,
        url
          ? `ดูรายละเอียดเพิ่มเติมได้ที่\n${url}`
          : "เพื่อนๆ คิดว่าจุดไหนโดดเด่นที่สุด หรืออยากให้รีวิวภาพสไตล์ไหนต่อ คอมเมนต์คุยกันได้เลยครับ!",
      ].join("\n\n") + note;

    const instagramCaption =
      [
        title,
        igSummary,
        "ดูรายละเอียดเพิ่มเติมได้ที่ลิงก์หน้าโปรไฟล์ครับ",
      ].join("\n\n") + note;

    return {
      linkedin: { captionJp: linkedinCaption, hashtags: liTags },
      x: { captionJp: xCaption, hashtags: xTags },
      facebook: { captionJp: facebookCaption, hashtags: fbTags },
      instagram: { captionJp: instagramCaption, hashtags: igTags },
    };
  }

  if (params.resolvedLang === "en") {
    const liTags = ["#UIUX", "#ProductDesign", "#DesignReview", "#altdesignoffice"];
    const xTags = ["#Design", "#UIUX"];
    const fbTags = ["#DesignStudio", "#Creative", "#altdesignoffice"];
    const igTags = [
      "#altdesignoffice",
      "#designreview",
      "#uiuxdesign",
      "#digitalart",
      "#creative",
    ];

    const linkedinCaption =
      [
        title,
        liSummary,
        url
          ? `Learn more:\n${url}\n\nWhat detail stands out most to you?`
          : "What detail stands out most to you? Let us know in the comments.",
      ].join("\n\n") + note;

    const xSuffixParts: string[] = [];
    if (url) xSuffixParts.push(url);
    xSuffixParts.push(xTags.join(" "));
    const xCaption = fitToXWeight(
      `${title}\n${xLead}`,
      xSuffixParts.join("\n")
    );

    const facebookCaption =
      [
        title,
        fbSummary,
        url
          ? `Read the full details here:\n${url}`
          : "Feel free to share your thoughts or questions in the comments!",
      ].join("\n\n") + note;

    const instagramCaption =
      [title, igSummary, "Link in bio for full details."].join("\n\n") + note;

    return {
      linkedin: { captionJp: linkedinCaption, hashtags: liTags },
      x: { captionJp: xCaption, hashtags: xTags },
      facebook: { captionJp: facebookCaption, hashtags: fbTags },
      instagram: { captionJp: instagramCaption, hashtags: igTags },
    };
  }

  // Japanese default
  const liTags = params.guidelines.platformRules.linkedin.defaultHashtags.slice(
    0,
    Math.max(1, params.guidelines.platformRules.linkedin.hashtagMax)
  );
  const xTags = params.guidelines.platformRules.x.defaultHashtags.slice(
    0,
    Math.min(2, Math.max(0, params.guidelines.platformRules.x.hashtagMax))
  );
  const fbTags = params.guidelines.platformRules.facebook.defaultHashtags.slice(
    0,
    Math.max(1, params.guidelines.platformRules.facebook.hashtagMax)
  );
  const igTags = params.guidelines.platformRules.instagram.defaultHashtags.slice(
    0,
    Math.max(1, params.guidelines.platformRules.instagram.hashtagMax)
  );

  const linkedinCaption =
    [
      `${title} — デザインと実装の視点からご紹介します。`,
      liSummary,
      params.campaignGoal
        ? `今回の取り組みでは「${params.campaignGoal}」を軸に、細部まで丁寧に設計しました。`
        : "今回の取り組みでは、見た目の美しさだけでなく使いやすさと運用性まで丁寧に設計しました。",
      url
        ? `詳細はこちらをご覧ください。\n${url}\n\n皆さんのプロジェクトではどのような課題を重視されていますか？`
        : "皆さんのプロジェクトではどのような課題を重視されていますか？ぜひコメントで教えてください。",
    ].join("\n\n") + note;

  const xSuffixParts: string[] = [];
  if (url) xSuffixParts.push(url);
  if (xTags.length > 0) xSuffixParts.push(xTags.join(" "));
  const xCaption = fitToXWeight(
    `${title}\n${xLead}`,
    xSuffixParts.join(" ")
  );

  const facebookCaption =
    [
      `こんにちは、${params.guidelines.brandName}です。`,
      `今回は「${title}」についてご紹介します。`,
      fbSummary,
      url
        ? `詳しい背景や制作のポイントは、ぜひ以下のリンクからご覧ください。\n${url}`
        : "ご質問やご相談などがありましたら、お気軽にメッセージをお寄せください。",
    ].join("\n\n") + note;

  const instagramCaption =
    [
      `${title}。`,
      igSummary,
      "詳細はプロフィールのリンクからご覧ください。",
    ].join("\n\n") + note;

  return {
    linkedin: { captionJp: linkedinCaption, hashtags: liTags },
    x: { captionJp: xCaption, hashtags: xTags },
    facebook: { captionJp: facebookCaption, hashtags: fbTags },
    instagram: { captionJp: instagramCaption, hashtags: igTags },
  };
}

export async function generatePlatformCopies(params: {
  title: string;
  rawBriefJp: string;
  campaignGoal?: string;
  targetUrl?: string;
  enabledPlatforms: Platform[];
  guidelines: BrandGuidelines;
  imageDescriptions?: string[];
  customInstruction?: string;
  outputLanguage?: OutputLanguage;
  platformAngles?: Partial<Record<Platform, string>>;
  approvedKnowledge?: string[];
  tone4E?: string;
  enableUtm?: boolean;
}): Promise<{
  results: Record<Platform, { captionJp: string; hashtags: string[] }>;
  aiSource: AiSource;
  resolvedLanguage: ResolvedLanguage;
}> {
  const resolvedLang = resolveOutputLanguage(
    params.outputLanguage,
    `${params.title}\n${params.rawBriefJp}`
  );

  const fallback = buildMockCopies({ ...params, resolvedLang });
  const hasClaude = isClaudeConfigured();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!hasClaude && !geminiKey) {
    return {
      results: fallback,
      aiSource: "mock",
      resolvedLanguage: resolvedLang,
    };
  }

  const g = params.guidelines;
  const targetLanguageName =
    resolvedLang === "th"
      ? "Thai (ภาษาไทย)"
      : resolvedLang === "en"
        ? "English"
        : "Japanese (日本語)";

  const platformRuleSummary = params.enabledPlatforms
    .map((p) => {
      const rule = g.platformRules[p];
      const angle = params.platformAngles?.[p]?.trim();
      const examples = (rule.examplePosts ?? [])
        .map((ex) => ex.trim())
        .filter(Boolean)
        .slice(-3);
      const exampleBlock =
        examples.length > 0
          ? `\n  - Few-shot style examples:\n${examples
              .map((ex, i) => `    ${i + 1}. "${ex.replace(/\n+/g, " / ")}"`)
              .join("\n")}`
          : "";
      const angleLine = angle
        ? `\n  - Campaign-specific angle / context focus: ${angle}`
        : "";
      const utmLine =
        params.targetUrl?.trim() &&
        params.enableUtm !== false &&
        p !== "instagram"
          ? `\n  - Preferred tracking URL for this platform (use when adding a link): ${buildUtmUrl(params.targetUrl.trim(), { platform: p, campaignTitle: params.title })}`
          : "";
      return `- ${p} (${rule.label}):
  - Politeness/Tone: ${rule.politenessLevel}
  - Structure: ${rule.toneInstructionsJp}
  - Hashtag count: ${rule.hashtagMin}–${rule.hashtagMax}
  - CTA rule: ${rule.ctaRuleJp}${angleLine}${utmLine}${exampleBlock}`;
    })
    .join("\n\n");

  const knowledgeBlock =
    params.approvedKnowledge && params.approvedKnowledge.length > 0
      ? `\n\nApproved Company & Japanese Knowledge (public/media-safe only):\n${params.approvedKnowledge
          .map((line) => `- ${line}`)
          .join("\n")}`
      : "";

  const tone4EOption = params.tone4E
    ? TONE_4E_OPTIONS.find((opt) => opt.id === params.tone4E)
    : undefined;
  const tone4ELine = tone4EOption
    ? `\n4E Content Intent / Mood: ${tone4EOption.labelEn} (${tone4EOption.labelJa}) — ${tone4EOption.promptDirective}`
    : "";

  const prompt = `You are a senior social media copywriter for "${g.brandName}".
Adapt the brief below into clean, engaging, ready-to-publish posts in **${targetLanguageName}** for each platform.

Brand description:
${g.brandDescriptionJp}

Core tone guidelines:
${g.coreToneRulesJp}

Forbidden NG words (never use):
${g.ngWords.join(", ") || "None"}${knowledgeBlock}

Campaign details:
- Title: ${params.title}
- Goal: ${params.campaignGoal || "Unspecified"}
- Target URL: ${params.targetUrl || "None"}
- Media description: ${(params.imageDescriptions ?? []).join(" / ") || "None"}
- Extra instruction: ${params.customInstruction || "None"}${tone4ELine}

Raw brief:
${params.rawBriefJp}

Platform rules:
${platformRuleSummary}

CRITICAL FORMATTING RULES:
1. Write ALL outputs in natural **${targetLanguageName}**. Do NOT mix in greetings from another language.
2. NEVER output raw Markdown syntax (no ###, no **, no __, no ---, no backticks, no "* " list markers). Use blank lines between paragraphs and "• " for bullet lists.
3. Ignore any meta-commentary or chat-assistant boilerplate in the raw brief (such as "Here are some suggested titles:" or "เลือกให้ตามอารมณ์ที่ต้องการใช้ครับ") — distill only the actual content/story into a natural, publication-ready social post.
4. Summarize and adapt the brief cleanly for social media — do NOT dump the entire raw brief verbatim.
5. For X (x): total weighted length MUST be <= 280 (URLs = 23, CJK/emoji = 2, ASCII/Thai ≈ 1–2).
6. For Instagram (instagram): never put raw clickable URLs in the caption; direct readers to the link in bio.
7. Return hashtags as an array of strings starting with "#".`;

  const mergeParsed = (
    parsed: Partial<Record<Platform, { captionJp: string; hashtags: string[] }>>
  ) => {
    const results = {} as Record<
      Platform,
      { captionJp: string; hashtags: string[] }
    >;
    for (const p of PLATFORMS) {
      results[p] = parsed[p]?.captionJp
        ? {
            captionJp: cleanMarkdownForSocial(parsed[p]!.captionJp),
            hashtags: Array.isArray(parsed[p]!.hashtags)
              ? parsed[p]!.hashtags
              : fallback[p].hashtags,
          }
        : fallback[p];
    }
    return results;
  };

  // 1. Prefer Claude API when ANTHROPIC_API_KEY is configured
  if (hasClaude) {
    try {
      const parsed = await generatePlatformCopiesWithClaude({
        prompt,
        platforms: params.enabledPlatforms,
      });
      return {
        results: mergeParsed(parsed),
        aiSource: "claude",
        resolvedLanguage: resolvedLang,
      };
    } catch (err) {
      console.warn("[claude] generatePlatformCopies fallback:", err);
    }
  }

  // 2. Fallback to Gemini API when GEMINI_API_KEY is configured
  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              linkedin: {
                type: Type.OBJECT,
                properties: {
                  captionJp: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["captionJp", "hashtags"],
              },
              x: {
                type: Type.OBJECT,
                properties: {
                  captionJp: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["captionJp", "hashtags"],
              },
              facebook: {
                type: Type.OBJECT,
                properties: {
                  captionJp: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["captionJp", "hashtags"],
              },
              instagram: {
                type: Type.OBJECT,
                properties: {
                  captionJp: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["captionJp", "hashtags"],
              },
            },
            required: ["linkedin", "x", "facebook", "instagram"],
          },
        },
      });

      const parsed = JSON.parse(response.text ?? "{}") as Partial<
        Record<Platform, { captionJp: string; hashtags: string[] }>
      >;
      return {
        results: mergeParsed(parsed),
        aiSource: "gemini",
        resolvedLanguage: resolvedLang,
      };
    } catch (err) {
      console.warn("[gemini] generatePlatformCopies fallback:", err);
    }
  }

  return {
    results: fallback,
    aiSource: "mock",
    resolvedLanguage: resolvedLang,
  };
}
