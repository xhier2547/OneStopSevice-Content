import { randomUUID } from "node:crypto";
import type { CampaignStatus, Platform, PlatformPost } from "@/types/domain";
import {
  getCampaignById,
  listCampaigns,
  updatePlatformPost,
} from "@/lib/campaign-store";
import { decryptToken } from "@/lib/crypto";
import { sendTeamNotification } from "@/lib/notifier";
import { refreshPlatformToken } from "@/lib/oauth-refresh";
import {
  appendPublishLog,
  getConnection,
  type PublishLogRecord,
} from "@/lib/publish-store";
import { getMediaUrl } from "@/lib/storage";
import { MockDryRunAdapter } from "./dry-run-adapter";
import {
  FacebookLiveAdapter,
  InstagramLiveAdapter,
  LinkedInLiveAdapter,
  XLiveAdapter,
} from "./live-adapters";
import type { PublishResult, SocialPublisherAdapter } from "./types";

export function getPublishMode(): "dry_run" | "live" {
  return process.env.APP_PUBLISH_MODE === "live" ? "live" : "dry_run";
}

function getAdapter(
  platform: Platform,
  mode: "dry_run" | "live"
): SocialPublisherAdapter {
  if (mode !== "live") {
    return new MockDryRunAdapter();
  }
  switch (platform) {
    case "linkedin":
      return new LinkedInLiveAdapter();
    case "x":
      return new XLiveAdapter();
    case "facebook":
      return new FacebookLiveAdapter();
    case "instagram":
      return new InstagramLiveAdapter();
  }
}

export async function publishPlatformPost(params: {
  campaignId: string;
  platform: Platform;
  simulateFailure?: boolean;
  modeOverride?: "dry_run" | "live";
}): Promise<{
  post: PlatformPost;
  campaignStatus: CampaignStatus;
  result: PublishResult;
  log: PublishLogRecord;
} | null> {
  const bundle = await getCampaignById(params.campaignId);
  if (!bundle) return null;

  const post = bundle.platformPosts.find((p) => p.platform === params.platform);
  if (!post) return null;

  const selectedVariants = bundle.mediaVariants
    .filter((v) => v.platformPostId === post.id && v.selected && v.processedR2Key)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const mediaKeys = selectedVariants.map((v) => v.processedR2Key!);
  const mediaUrls = mediaKeys.map((key) => getMediaUrl(key));

  let connection = await getConnection(params.platform);
  const hasRealConnection =
    connection.status === "connected" &&
    connection.accountType !== "sandbox" &&
    Boolean(connection.accessTokenEnc);

  let mode: "dry_run" | "live" = "dry_run";
  if (params.simulateFailure) {
    mode = "dry_run";
  } else if (params.modeOverride === "live") {
    mode = "live";
  } else if (params.modeOverride === "dry_run") {
    mode = "dry_run";
  } else if (hasRealConnection) {
    mode = "live";
  } else {
    mode = "dry_run";
  }

  let accessToken: string | null = null;
  if (mode === "live" && connection.accessTokenEnc) {
    // Proactively refresh if token expires within 5 minutes and a refresh token is stored.
    const expiresMs = connection.expiresAt
      ? new Date(connection.expiresAt).getTime()
      : null;
    if (
      connection.refreshTokenEnc &&
      expiresMs !== null &&
      Number.isFinite(expiresMs) &&
      expiresMs - Date.now() <= 5 * 60 * 1000
    ) {
      const outcome = await refreshPlatformToken(params.platform, true);
      if (outcome.status === "refreshed") {
        connection = await getConnection(params.platform);
      }
    }
    try {
      accessToken = connection.accessTokenEnc
        ? decryptToken(connection.accessTokenEnc)
        : null;
    } catch {
      accessToken = null;
    }
  }

  await updatePlatformPost(params.campaignId, params.platform, {
    publishStatus: "publishing",
    errorMessage: null,
  });

  const adapter = getAdapter(params.platform, mode);
  const result = await adapter.publish({
    campaignId: bundle.campaign.id,
    campaignTitle: bundle.campaign.title,
    platform: params.platform,
    captionJp: post.editedCaptionJp,
    hashtags: post.hashtags,
    mediaUrls,
    mediaKeys,
    accountId: connection.externalAccountId,
    accessToken,
    simulateFailure: params.simulateFailure,
  });

  const now = new Date().toISOString();
  const updated = await updatePlatformPost(params.campaignId, params.platform, {
    publishStatus: result.ok ? "published" : "failed",
    externalPostId: result.ok ? (result.externalPostId ?? null) : null,
    externalPostUrl: result.ok ? (result.externalPostUrl ?? null) : null,
    errorMessage: result.ok ? null : (result.errorMessage ?? "Publish failed"),
    approvedAt: post.approvedAt ?? (result.ok ? now : null),
  });

  const log = await appendPublishLog({
    id: randomUUID(),
    campaignId: bundle.campaign.id,
    campaignTitle: bundle.campaign.title,
    platform: params.platform,
    mode: result.mode,
    status: result.ok ? "published" : "failed",
    externalPostId: result.externalPostId ?? null,
    externalPostUrl: result.externalPostUrl ?? null,
    errorMessage: result.errorMessage ?? null,
    mediaCount: mediaUrls.length,
    executedAt: now,
  });

  if (mode === "live") {
    void sendTeamNotification({
      type: result.ok ? "published" : "failed",
      title: result.ok
        ? `Published to ${params.platform}: ${bundle.campaign.title}`
        : `Publish Failed (${params.platform}): ${bundle.campaign.title}`,
      message: result.ok
        ? `Campaign "${bundle.campaign.title}" was published live on ${params.platform}.`
        : result.errorMessage ?? "Publish failed",
      url: result.ok ? (result.externalPostUrl ?? undefined) : undefined,
    });
  }

  if (!updated) return null;

  return {
    post: updated.post,
    campaignStatus: updated.campaignStatus,
    result,
    log,
  };
}

export async function runDueScheduledPosts(): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  results: {
    campaignId: string;
    campaignTitle: string;
    platform: Platform;
    ok: boolean;
    errorMessage?: string;
  }[];
}> {
  const bundles = await listCampaigns();
  const nowMs = Date.now();

  const dueJobs: { campaignId: string; campaignTitle: string; platform: Platform }[] =
    [];

  for (const bundle of bundles) {
    for (const post of bundle.platformPosts) {
      if (
        post.enabled &&
        post.publishStatus === "scheduled" &&
        post.scheduledAt &&
        new Date(post.scheduledAt).getTime() <= nowMs
      ) {
        dueJobs.push({
          campaignId: bundle.campaign.id,
          campaignTitle: bundle.campaign.title,
          platform: post.platform,
        });
      }
    }
  }

  let succeeded = 0;
  let failed = 0;
  const results: {
    campaignId: string;
    campaignTitle: string;
    platform: Platform;
    ok: boolean;
    errorMessage?: string;
  }[] = [];

  for (const job of dueJobs) {
    const out = await publishPlatformPost({
      campaignId: job.campaignId,
      platform: job.platform,
    });
    const ok = Boolean(out?.result.ok);
    if (ok) succeeded++;
    else failed++;
    results.push({
      ...job,
      ok,
      errorMessage: out?.result.errorMessage,
    });
  }

  return {
    processed: dueJobs.length,
    succeeded,
    failed,
    results,
  };
}
