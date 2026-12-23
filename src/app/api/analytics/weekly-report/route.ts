import { NextResponse } from "next/server";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/types/domain";
import { listCampaigns } from "@/lib/campaign-store";
import { listPublishLogs } from "@/lib/publish-store";
import { listPostMetrics, type PostMetricRecord } from "@/lib/analytics-store";
import { getClaudeModel, isClaudeConfigured } from "@/lib/ai/claude";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

interface PlatformStat {
  platform: Platform;
  label: string;
  attempts: number;
  published: number;
  failed: number;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  engagement: number;
}

interface TopPostStat {
  campaignId: string;
  campaignTitle: string;
  platform: Platform;
  platformLabel: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  engagement: number;
  externalPostUrl: string | null;
}

interface WeeklyReportStats {
  totalCampaigns: number;
  totalPublished: number;
  totalAttempts: number;
  successRate: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalImpressions: number;
  byPlatform: PlatformStat[];
  topPosts: TopPostStat[];
}

interface GeneratedReport {
  headline: string;
  summary: string;
  highlights: string[];
  recommendations: string[];
  markdownReport: string;
}

interface AnthropicResponse {
  content?: { type?: string; text?: string }[];
  error?: { message?: string };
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

function buildLocalReport(
  stats: WeeklyReportStats,
  generatedAt: string
): GeneratedReport {
  const dateStr = generatedAt.slice(0, 10);
  const totalEngagement =
    stats.totalLikes + stats.totalComments + stats.totalShares;

  const activePlatforms = stats.byPlatform.filter(
    (p) => p.attempts > 0 || p.engagement > 0 || p.impressions > 0
  );
  const bestPlatform = [...activePlatforms].sort(
    (a, b) => b.engagement - a.engagement || b.published - a.published
  )[0];

  const headline =
    stats.totalPublished > 0
      ? `Weekly Report (${dateStr}): ${stats.totalPublished} Published Posts & ${totalEngagement.toLocaleString()} Total Engagements`
      : `Weekly Report (${dateStr}): ${stats.totalCampaigns} Campaign(s) in Pipeline`;

  const summary =
    stats.totalAttempts > 0
      ? `Across ${stats.totalCampaigns} campaign(s), the team executed ${stats.totalAttempts} publish attempt(s) with ${stats.totalPublished} succeeded (${stats.successRate}% success rate). Tracked metrics reached ${stats.totalImpressions.toLocaleString()} impressions and ${totalEngagement.toLocaleString()} engagements (${stats.totalLikes.toLocaleString()} likes, ${stats.totalComments.toLocaleString()} comments, ${stats.totalShares.toLocaleString()} shares).`
      : `There are currently ${stats.totalCampaigns} campaign(s) in the hub and no recorded publish attempts yet. Move drafts through review and publish to begin collecting weekly performance benchmarks.`;

  const highlights: string[] = [
    `Pipeline & Publishing: ${stats.totalCampaigns} total campaign(s), ${stats.totalPublished}/${stats.totalAttempts} publish attempts succeeded (${stats.successRate}%).`,
    `Reach & Engagement: ${stats.totalImpressions.toLocaleString()} impressions, ${stats.totalLikes.toLocaleString()} likes, ${stats.totalComments.toLocaleString()} comments, ${stats.totalShares.toLocaleString()} shares.`,
  ];

  if (bestPlatform) {
    highlights.push(
      `Leading Platform: ${bestPlatform.label} (${bestPlatform.published} published, ${bestPlatform.engagement.toLocaleString()} engagements, ${bestPlatform.impressions.toLocaleString()} impressions).`
    );
  }

  if (stats.topPosts.length > 0) {
    const top = stats.topPosts[0];
    highlights.push(
      `Top Post: "${top.campaignTitle}" on ${top.platformLabel} with ${top.engagement.toLocaleString()} total engagements.`
    );
  }

  const recommendations: string[] = [];
  if (stats.successRate < 90 && stats.totalAttempts > 0) {
    recommendations.push(
      `Investigate the ${stats.totalAttempts - stats.totalPublished} failed publish attempt(s) and verify platform OAuth tokens are healthy.`
    );
  }
  if (bestPlatform) {
    recommendations.push(
      `Double down on ${bestPlatform.label} formats while testing stronger opening hooks on lower-volume channels.`
    );
  } else {
    recommendations.push(
      `Publish your first approved campaign across all 4 platforms to establish baseline engagement metrics.`
    );
  }
  const zeroActivityPlatforms = stats.byPlatform.filter(
    (p) => p.published === 0
  );
  if (zeroActivityPlatforms.length > 0) {
    recommendations.push(
      `Expand reach to inactive channel(s): ${zeroActivityPlatforms.map((p) => p.label).join(", ")}.`
    );
  } else {
    recommendations.push(
      `Sync live analytics regularly and feed top-performing posts into Brand Voice examples to sharpen future AI copy.`
    );
  }

  const platformRows = stats.byPlatform
    .map(
      (p) =>
        `| ${p.label} | ${p.published}/${p.attempts} | ${p.impressions.toLocaleString()} | ${p.likes.toLocaleString()} | ${p.comments.toLocaleString()} | ${p.shares.toLocaleString()} |`
    )
    .join("\n");

  const topPostLines =
    stats.topPosts.length > 0
      ? stats.topPosts
          .map(
            (p, idx) =>
              `${idx + 1}. **${p.campaignTitle}** (${p.platformLabel}) — ${p.engagement.toLocaleString()} engagements (${p.likes} likes, ${p.comments} comments, ${p.shares} shares)`
          )
          .join("\n")
      : "- No post metrics synced yet.";

  const markdownReport = [
    `# ${headline}`,
    ``,
    `_Generated: ${generatedAt}_`,
    ``,
    `## Executive Summary`,
    summary,
    ``,
    `## Key Metrics`,
    `- **Total Campaigns:** ${stats.totalCampaigns}`,
    `- **Published / Attempts:** ${stats.totalPublished} / ${stats.totalAttempts} (${stats.successRate}%)`,
    `- **Impressions:** ${stats.totalImpressions.toLocaleString()}`,
    `- **Likes / Comments / Shares:** ${stats.totalLikes.toLocaleString()} / ${stats.totalComments.toLocaleString()} / ${stats.totalShares.toLocaleString()}`,
    ``,
    `## Highlights`,
    ...highlights.map((h) => `- ${h}`),
    ``,
    `## Platform Breakdown`,
    `| Platform | Published/Attempts | Impressions | Likes | Comments | Shares |`,
    `| --- | --- | --- | --- | --- | --- |`,
    platformRows,
    ``,
    `## Top Posts`,
    topPostLines,
    ``,
    `## Recommendations`,
    ...recommendations.map((r) => `- ${r}`),
  ].join("\n");

  return { headline, summary, highlights, recommendations, markdownReport };
}

async function generateReportWithClaude(
  stats: WeeklyReportStats,
  generatedAt: string
): Promise<GeneratedReport> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const prompt = [
    "You are a senior marketing analytics strategist writing a concise weekly executive report for alt-design-office.tech.",
    "Use ONLY the exact numbers provided below. Do not invent metrics.",
    `Generated timestamp: ${generatedAt}`,
    "",
    "DATA (JSON):",
    JSON.stringify(stats, null, 2),
    "",
    "Return ONLY a valid JSON object with this exact shape:",
    '{',
    '  "headline": "concise executive headline (1 sentence)",',
    '  "summary": "executive summary paragraph (2-3 sentences)",',
    '  "highlights": ["3-5 factual bullet strings citing exact numbers"],',
    '  "recommendations": ["3 actionable next-step bullet strings"],',
    '  "markdownReport": "complete formatted Markdown report including title, summary, key metrics, platform breakdown table, top posts, and recommendations"',
    '}',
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
      max_tokens: 2048,
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: prompt }],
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
  const parsed = JSON.parse(extractJsonObject(text)) as Partial<GeneratedReport>;

  const fallback = buildLocalReport(stats, generatedAt);
  return {
    headline:
      typeof parsed.headline === "string" && parsed.headline.trim()
        ? parsed.headline.trim()
        : fallback.headline,
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : fallback.summary,
    highlights:
      Array.isArray(parsed.highlights) && parsed.highlights.length > 0
        ? parsed.highlights.map((h) => String(h).trim()).filter(Boolean)
        : fallback.highlights,
    recommendations:
      Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0
        ? parsed.recommendations.map((r) => String(r).trim()).filter(Boolean)
        : fallback.recommendations,
    markdownReport:
      typeof parsed.markdownReport === "string" && parsed.markdownReport.trim()
        ? parsed.markdownReport.trim()
        : fallback.markdownReport,
  };
}

export async function POST() {
  try {
    const [campaigns, publishLogs, metricsResult] = await Promise.all([
      listCampaigns(),
      listPublishLogs(100),
      listPostMetrics(),
    ]);

    const metrics: PostMetricRecord[] = metricsResult.metrics;

    const totalCampaigns = campaigns.length;
    const totalAttempts = publishLogs.length;
    const totalPublished = publishLogs.filter(
      (l) => l.status === "published"
    ).length;
    const successRate =
      totalAttempts > 0
        ? Math.round((totalPublished / totalAttempts) * 1000) / 10
        : 0;

    let totalLikes = 0;
    let totalComments = 0;
    let totalShares = 0;
    let totalImpressions = 0;

    const byPlatformMap = new Map<Platform, PlatformStat>();
    for (const p of PLATFORMS) {
      byPlatformMap.set(p, {
        platform: p,
        label: PLATFORM_SPECS[p].label,
        attempts: 0,
        published: 0,
        failed: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        impressions: 0,
        engagement: 0,
      });
    }

    for (const log of publishLogs) {
      const entry = byPlatformMap.get(log.platform);
      if (!entry) continue;
      entry.attempts += 1;
      if (log.status === "published") entry.published += 1;
      else entry.failed += 1;
    }

    for (const m of metrics) {
      totalLikes += m.likes;
      totalComments += m.comments;
      totalShares += m.shares;
      totalImpressions += m.impressions;

      const entry = byPlatformMap.get(m.platform);
      if (!entry) continue;
      entry.likes += m.likes;
      entry.comments += m.comments;
      entry.shares += m.shares;
      entry.impressions += m.impressions;
      entry.engagement += m.likes + m.comments + m.shares;
    }

    const byPlatform = PLATFORMS.map((p) => byPlatformMap.get(p)!);

    const topPosts: TopPostStat[] = [...metrics]
      .sort(
        (a, b) =>
          b.likes + b.comments + b.shares - (a.likes + a.comments + a.shares)
      )
      .slice(0, 5)
      .map((m) => ({
        campaignId: m.campaignId,
        campaignTitle: m.campaignTitle,
        platform: m.platform,
        platformLabel: PLATFORM_SPECS[m.platform].label,
        likes: m.likes,
        comments: m.comments,
        shares: m.shares,
        impressions: m.impressions,
        engagement: m.likes + m.comments + m.shares,
        externalPostUrl: m.externalPostUrl,
      }));

    const stats: WeeklyReportStats = {
      totalCampaigns,
      totalPublished,
      totalAttempts,
      successRate,
      totalLikes,
      totalComments,
      totalShares,
      totalImpressions,
      byPlatform,
      topPosts,
    };

    const generatedAt = new Date().toISOString();
    let report: GeneratedReport;
    let aiSource: "claude" | "local" = "local";

    if (isClaudeConfigured()) {
      try {
        report = await generateReportWithClaude(stats, generatedAt);
        aiSource = "claude";
      } catch (err) {
        console.warn(
          "[weekly-report] Claude generation failed, using local fallback:",
          err instanceof Error ? err.message : err
        );
        report = buildLocalReport(stats, generatedAt);
        aiSource = "local";
      }
    } else {
      report = buildLocalReport(stats, generatedAt);
      aiSource = "local";
    }

    return NextResponse.json({
      data: {
        stats,
        headline: report.headline,
        summary: report.summary,
        highlights: report.highlights,
        recommendations: report.recommendations,
        markdownReport: report.markdownReport,
        aiSource,
        generatedAt,
      },
    });
  } catch (err) {
    console.error("[weekly-report] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate weekly report.",
      },
      { status: 500 }
    );
  }
}
