import { NextResponse } from "next/server";
import { getClaudeModel, isClaudeConfigured } from "@/lib/ai/claude";
import { getBrandGuidelines } from "@/lib/brand-store";
import { listCampaigns } from "@/lib/campaign-store";
import {
  CAMPAIGN_TEMPLATES,
  type CampaignTemplateId,
} from "@/lib/campaign-templates";
import {
  TONE_4E_MODES,
  type Tone4EMode,
} from "@/lib/japanese-marketing";
import { getApprovedKnowledgeContext } from "@/lib/knowledge-store";

export interface WeeklyPlanIdea {
  day: string;
  recommendedJst: string;
  title: string;
  brief: string;
  goal: string;
  tone4E: Tone4EMode;
  templateId: CampaignTemplateId;
}

interface AnthropicResponse {
  content?: { type?: string; text?: string }[];
  error?: { message?: string };
}

const VALID_TEMPLATES: CampaignTemplateId[] = CAMPAIGN_TEMPLATES.map(
  (t) => t.id
);

const DEFAULT_DAY_SLOTS: { day: string; recommendedJst: string }[] = [
  { day: "Mon", recommendedJst: "08:00 JST" },
  { day: "Wed", recommendedJst: "12:15 JST" },
  { day: "Fri", recommendedJst: "19:30 JST" },
  { day: "Tue", recommendedJst: "12:15 JST" },
  { day: "Thu", recommendedJst: "08:00 JST" },
];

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

function normalizeTone(value: unknown, fallbackIndex: number): Tone4EMode {
  if (
    typeof value === "string" &&
    TONE_4E_MODES.includes(value as Tone4EMode)
  ) {
    return value as Tone4EMode;
  }
  return TONE_4E_MODES[fallbackIndex % TONE_4E_MODES.length];
}

function normalizeTemplate(
  value: unknown,
  fallbackIndex: number
): CampaignTemplateId {
  if (
    typeof value === "string" &&
    VALID_TEMPLATES.includes(value as CampaignTemplateId)
  ) {
    return value as CampaignTemplateId;
  }
  return VALID_TEMPLATES[fallbackIndex % VALID_TEMPLATES.length];
}

function clampCount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 4;
  return Math.max(3, Math.min(5, Math.round(num)));
}

function buildLocalWeeklyPlan(
  count: number,
  focus?: string
): WeeklyPlanIdea[] {
  const focusSuffix = focus?.trim() ? `（テーマ: ${focus.trim()}）` : "";

  const baseIdeas: WeeklyPlanIdea[] = [
    {
      day: "Mon",
      recommendedJst: "08:00 JST",
      title: `UI/UXの迷いを減らす余白設計3原則${focusSuffix}`,
      brief:
        "情報量が多いBtoB画面でも視線誘導をスムーズにする余白・コントラスト・グルーピングの基本を、alt-design-office.techの視点でわかりやすく整理して発信する。",
      goal: "専門性の認知・保存・シェア獲得",
      tone4E: "educate",
      templateId: "uiux_tips",
    },
    {
      day: "Tue",
      recommendedJst: "12:15 JST",
      title: `制作現場のリアル：デザインレビューで大切にしていること${focusSuffix}`,
      brief:
        "見た目だけでなく「なぜこの設計なのか」を言語化し合うスタジオ内のレビュー風景と、クライアントへの伴走姿勢を温かみのあるトーンで共有する。",
      goal: "ブランド親近感の向上・採用認知",
      tone4E: "entertain",
      templateId: "team_culture",
    },
    {
      day: "Thu",
      recommendedJst: "12:15 JST",
      title: `SaaS管理画面リニューアル：操作ステップ約40%削減の舞台裏${focusSuffix}`,
      brief:
        "BtoB向けSaaS企業様の管理画面ナビゲーションと情報設計を見直し、主要タスク完了ステップを約40%削減した改善アプローチを構造化して紹介する（社名は非公開表現）。",
      goal: "問い合わせ獲得・デザイン実績の認知向上",
      tone4E: "empower",
      templateId: "case_study",
    },
    {
      day: "Fri",
      recommendedJst: "19:30 JST",
      title: `今のWebサイト・プロダクトで一番気になっているUX課題は？${focusSuffix}`,
      brief:
        "フォーム離脱・情報の見つけにくさ・モバイル表示など、現場でよくある悩みを柔らかく問いかけ、気軽にコメントや相談へつながる対話型の投稿にする。",
      goal: "フォロワーとの対話・相談導線の活性化",
      tone4E: "engage",
      templateId: "announcement",
    },
    {
      day: "Sat",
      recommendedJst: "10:00 JST",
      title: `実装まで見据えたデザインシステムの小さく始めるコツ${focusSuffix}`,
      brief:
        "大規模な作り直しをしなくても、ボタン・タイポグラフィ・カラートークンの統一から着手することで開発速度とブランド一貫性を両立する方法を紹介する。",
      goal: "ブックマーク獲得・技術信頼性の向上",
      tone4E: "educate",
      templateId: "uiux_tips",
    },
  ];

  return baseIdeas.slice(0, count);
}

async function generateWeeklyPlanWithClaude(params: {
  count: number;
  focus?: string;
  brandName: string;
  brandDescription: string;
  coreToneRules: string;
  ngWords: string[];
  approvedKnowledge: string[];
  recentTitles: string[];
}): Promise<WeeklyPlanIdea[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const focusBlock = params.focus?.trim()
    ? `Requested weekly focus: "${params.focus.trim()}"`
    : "No specific focus provided — plan a well-rounded week for a Japanese UI/UX design & web studio.";

  const knowledgeBlock =
    params.approvedKnowledge.length > 0
      ? params.approvedKnowledge.map((line, i) => `${i + 1}. ${line}`).join("\n")
      : "None provided. Stick strictly to general UI/UX, web design, and studio workflow principles without inventing client names or unverified metrics.";

  const recentBlock =
    params.recentTitles.length > 0
      ? params.recentTitles.map((t) => `- ${t}`).join("\n")
      : "None";

  const prompt = `Plan exactly ${params.count} social media campaign ideas for "${params.brandName}" (${params.brandDescription}).

${focusBlock}

Brand tone rules:
${params.coreToneRules}

Forbidden NG words:
${params.ngWords.join(", ") || "None"}

Approved-for-media knowledge (USE ONLY THESE FACTS; NEVER invent confidential client names or unapproved metrics):
${knowledgeBlock}

Recent campaign titles to AVOID repeating:
${recentBlock}

Requirements:
- Balance ideas across the 4E mix: "educate", "entertain", "empower", "engage".
- Spread across realistic weekdays ("Mon", "Tue", "Wed", "Thu", "Fri", etc.) with JST peak times (e.g. "08:00 JST", "12:15 JST", "19:30 JST").
- Choose "templateId" strictly from: "case_study", "uiux_tips", "team_culture", "announcement".
- Write title, brief, and goal in crisp, natural Japanese suited for a professional design office (alt-design-office.tech).
- Keep brief concise (1–2 sentences) and ready to expand into a full 4-platform campaign.
- Do NOT use raw Markdown syntax inside any string field.

Return ONLY valid JSON matching:
{"ideas":[{"day":"Mon","recommendedJst":"08:00 JST","title":"...","brief":"...","goal":"...","tone4E":"educate","templateId":"uiux_tips"}]}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: getClaudeModel(),
      max_tokens: 2048,
      output_config: { effort: "low" },
      system:
        "You are a senior Japanese B2B & design studio content strategist. Respond with ONLY a valid JSON object (no markdown fences, no commentary).",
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
      `Claude Weekly Plan API error (${res.status}): ${json.error?.message ?? "Unknown error"}`
    );
  }

  const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(extractJsonObject(text)) as { ideas?: unknown };

  if (!Array.isArray(parsed.ideas)) {
    throw new Error("Claude response missing ideas array");
  }

  const ideas: WeeklyPlanIdea[] = parsed.ideas
    .map((item, idx) => {
      const obj = item as Partial<Record<keyof WeeklyPlanIdea, unknown>>;
      const slot = DEFAULT_DAY_SLOTS[idx % DEFAULT_DAY_SLOTS.length];
      return {
        day:
          typeof obj.day === "string" && obj.day.trim()
            ? obj.day.trim()
            : slot.day,
        recommendedJst:
          typeof obj.recommendedJst === "string" && obj.recommendedJst.trim()
            ? obj.recommendedJst.trim()
            : slot.recommendedJst,
        title: typeof obj.title === "string" ? obj.title.trim() : "",
        brief: typeof obj.brief === "string" ? obj.brief.trim() : "",
        goal: typeof obj.goal === "string" ? obj.goal.trim() : "",
        tone4E: normalizeTone(obj.tone4E, idx),
        templateId: normalizeTemplate(obj.templateId, idx),
      };
    })
    .filter((idea) => idea.title.length > 0 && idea.brief.length > 0)
    .slice(0, params.count);

  if (ideas.length === 0) {
    throw new Error("No valid weekly plan ideas parsed");
  }

  return ideas;
}

export async function POST(request: Request) {
  let focus: string | undefined;
  let count = 4;

  try {
    const rawText = await request.text();
    if (rawText.trim()) {
      const body = JSON.parse(rawText) as {
        focus?: unknown;
        count?: unknown;
      };
      if (typeof body.focus === "string") {
        focus = body.focus.trim().slice(0, 160) || undefined;
      }
      if (body.count !== undefined) {
        count = clampCount(body.count);
      }
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const [{ data: guidelines }, approvedKnowledge, recentBundles] =
    await Promise.all([
      getBrandGuidelines(),
      getApprovedKnowledgeContext(6),
      listCampaigns().catch(() => []),
    ]);

  const recentTitles = recentBundles
    .slice(0, 5)
    .map((bundle) => bundle.campaign.title)
    .filter(Boolean);

  if (isClaudeConfigured()) {
    try {
      const ideas = await generateWeeklyPlanWithClaude({
        count,
        focus,
        brandName: guidelines.brandName,
        brandDescription: guidelines.brandDescriptionJp,
        coreToneRules: guidelines.coreToneRulesJp,
        ngWords: guidelines.ngWords,
        approvedKnowledge,
        recentTitles,
      });

      return NextResponse.json({
        data: {
          ideas,
          aiSource: "claude" as const,
        },
      });
    } catch (err) {
      console.warn("[weekly-plan] Claude fallback:", err);
    }
  }

  return NextResponse.json({
    data: {
      ideas: buildLocalWeeklyPlan(count, focus),
      aiSource: "local" as const,
    },
  });
}
