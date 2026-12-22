import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  listPostMetrics,
  upsertPostMetrics,
  type PostMetricRecord,
} from "@/lib/analytics-store";
import { fetchLivePostMetrics } from "@/lib/analytics-fetcher";
import { listCampaigns } from "@/lib/campaign-store";
import { decryptToken } from "@/lib/crypto";
import { listConnections } from "@/lib/publish-store";

function buildSummary(metrics: PostMetricRecord[]) {
  const totalLikes = metrics.reduce((s, m) => s + m.likes, 0);
  const totalComments = metrics.reduce((s, m) => s + m.comments, 0);
  const totalShares = metrics.reduce((s, m) => s + m.shares, 0);
  const totalImpressions = metrics.reduce((s, m) => s + m.impressions, 0);
  const totalClicks = metrics.reduce((s, m) => s + m.clicks, 0);
  const totalEngagement = totalLikes + totalComments + totalShares;
  const engagementRate =
    totalImpressions > 0
      ? Number(((totalEngagement / totalImpressions) * 100).toFixed(2))
      : null;

  return {
    postCount: metrics.length,
    totalLikes,
    totalComments,
    totalShares,
    totalImpressions,
    totalClicks,
    totalEngagement,
    engagementRate,
  };
}

export async function GET() {
  const { metrics, persistedInDb } = await listPostMetrics();
  return NextResponse.json({
    metrics,
    summary: buildSummary(metrics),
    persistedInDb,
  });
}

export async function POST() {
  const [bundles, connections] = await Promise.all([
    listCampaigns(),
    listConnections(),
  ]);

  const tokenByPlatform = new Map<string, string>();
  for (const conn of connections) {
    if (conn.status === "connected" && conn.accessTokenEnc) {
      try {
        tokenByPlatform.set(conn.platform, decryptToken(conn.accessTokenEnc));
      } catch {
        // Skip corrupted/unreadable token
      }
    }
  }

  const now = new Date().toISOString();
  const syncedRecords: PostMetricRecord[] = [];
  let skippedCount = 0;

  for (const bundle of bundles) {
    for (const post of bundle.platformPosts) {
      const extId = post.externalPostId?.trim();
      const isLivePost =
        post.publishStatus === "published" &&
        Boolean(extId) &&
        !extId!.startsWith("dryrun_") &&
        !post.externalPostUrl?.startsWith("/sandbox");

      if (!isLivePost || !extId) {
        continue;
      }

      const accessToken = tokenByPlatform.get(post.platform);
      if (!accessToken) {
        skippedCount += 1;
        continue;
      }

      const result = await fetchLivePostMetrics({
        platform: post.platform,
        externalPostId: extId,
        accessToken,
      });

      const captionPreview = (post.editedCaptionJp || post.generatedCaptionJp || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 140);

      syncedRecords.push({
        id: randomUUID(),
        campaignId: bundle.campaign.id,
        campaignTitle: bundle.campaign.title,
        platform: post.platform,
        externalPostId: extId,
        externalPostUrl: post.externalPostUrl ?? null,
        captionPreview,
        likes: result.likes,
        comments: result.comments,
        shares: result.shares,
        impressions: result.impressions,
        clicks: result.clicks,
        engagementRate: result.engagementRate,
        source: "live_api",
        errorMessage: result.ok ? null : (result.errorMessage ?? "Sync failed"),
        syncedAt: now,
      });
    }
  }

  const { persistedInDb } = await upsertPostMetrics(syncedRecords);
  const { metrics } = await listPostMetrics();

  return NextResponse.json({
    metrics,
    summary: buildSummary(metrics),
    syncedCount: syncedRecords.length,
    skippedCount,
    persistedInDb,
  });
}
