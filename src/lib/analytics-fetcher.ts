import type { Platform } from "@/types/domain";

export interface LiveMetricFetchResult {
  ok: boolean;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  clicks: number;
  engagementRate: number | null;
  errorMessage?: string;
}

function calcEngagementRate(
  likes: number,
  comments: number,
  shares: number,
  impressions: number
): number | null {
  if (impressions <= 0) return null;
  return Number((((likes + comments + shares) / impressions) * 100).toFixed(2));
}

export async function fetchLivePostMetrics(params: {
  platform: Platform;
  externalPostId: string;
  accessToken: string;
}): Promise<LiveMetricFetchResult> {
  const { platform, externalPostId, accessToken } = params;

  try {
    if (platform === "facebook") {
      const encodedId = encodeURIComponent(externalPostId);
      const token = encodeURIComponent(accessToken);

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodedId}?fields=likes.summary(true),comments.summary(true),shares&access_token=${token}`
      );
      const json = (await res.json().catch(() => ({}))) as {
        likes?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
        shares?: { count?: number };
        error?: { message?: string };
      };

      if (!res.ok) {
        return {
          ok: false,
          likes: 0,
          comments: 0,
          shares: 0,
          impressions: 0,
          clicks: 0,
          engagementRate: null,
          errorMessage: `FB metrics (${res.status}): ${json.error?.message ?? "Unknown"}`,
        };
      }

      const likes = json.likes?.summary?.total_count ?? 0;
      const comments = json.comments?.summary?.total_count ?? 0;
      const shares = json.shares?.count ?? 0;
      let impressions = 0;
      let clicks = 0;

      // Best-effort insights fetch (requires read_insights permission)
      try {
        const insightsRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodedId}/insights?metric=post_impressions,post_clicks&access_token=${token}`
        );
        if (insightsRes.ok) {
          const insightsJson = (await insightsRes.json().catch(() => ({}))) as {
            data?: Array<{
              name?: string;
              values?: Array<{ value?: number }>;
            }>;
          };
          for (const metric of insightsJson.data ?? []) {
            const val = Number(metric.values?.[0]?.value ?? 0);
            if (metric.name === "post_impressions") impressions = val;
            if (metric.name === "post_clicks") clicks = val;
          }
        }
      } catch {
        // Ignore if app lacks insights scope
      }

      return {
        ok: true,
        likes,
        comments,
        shares,
        impressions,
        clicks,
        engagementRate: calcEngagementRate(likes, comments, shares, impressions),
      };
    }

    if (platform === "instagram") {
      const encodedId = encodeURIComponent(externalPostId);
      const token = encodeURIComponent(accessToken);

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodedId}?fields=like_count,comments_count&access_token=${token}`
      );
      const json = (await res.json().catch(() => ({}))) as {
        like_count?: number;
        comments_count?: number;
        error?: { message?: string };
      };

      if (!res.ok) {
        return {
          ok: false,
          likes: 0,
          comments: 0,
          shares: 0,
          impressions: 0,
          clicks: 0,
          engagementRate: null,
          errorMessage: `IG metrics (${res.status}): ${json.error?.message ?? "Unknown"}`,
        };
      }

      const likes = json.like_count ?? 0;
      const comments = json.comments_count ?? 0;
      let shares = 0;
      let impressions = 0;

      // Best-effort IG media insights
      try {
        const insightsRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodedId}/insights?metric=impressions,reach,saved&access_token=${token}`
        );
        if (insightsRes.ok) {
          const insightsJson = (await insightsRes.json().catch(() => ({}))) as {
            data?: Array<{
              name?: string;
              values?: Array<{ value?: number }>;
            }>;
          };
          for (const metric of insightsJson.data ?? []) {
            const val = Number(metric.values?.[0]?.value ?? 0);
            if (metric.name === "impressions" || (metric.name === "reach" && impressions === 0)) {
              impressions = val;
            }
            if (metric.name === "saved") shares = val;
          }
        }
      } catch {
        // Ignore if app lacks insights scope
      }

      return {
        ok: true,
        likes,
        comments,
        shares,
        impressions,
        clicks: 0,
        engagementRate: calcEngagementRate(likes, comments, shares, impressions),
      };
    }

    if (platform === "x") {
      const res = await fetch(
        `https://api.twitter.com/2/tweets/${encodeURIComponent(externalPostId)}?tweet.fields=public_metrics`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        data?: {
          public_metrics?: {
            like_count?: number;
            reply_count?: number;
            retweet_count?: number;
            impression_count?: number;
          };
        };
        detail?: string;
        title?: string;
      };

      if (!res.ok) {
        return {
          ok: false,
          likes: 0,
          comments: 0,
          shares: 0,
          impressions: 0,
          clicks: 0,
          engagementRate: null,
          errorMessage: `X metrics (${res.status}): ${json.detail ?? json.title ?? "Unknown"}`,
        };
      }

      const pm = json.data?.public_metrics;
      const likes = pm?.like_count ?? 0;
      const comments = pm?.reply_count ?? 0;
      const shares = pm?.retweet_count ?? 0;
      const impressions = pm?.impression_count ?? 0;

      return {
        ok: true,
        likes,
        comments,
        shares,
        impressions,
        clicks: 0,
        engagementRate: calcEngagementRate(likes, comments, shares, impressions),
      };
    }

    // LinkedIn socialMetadata
    const res = await fetch(
      `https://api.linkedin.com/rest/socialMetadata/${encodeURIComponent(externalPostId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "LinkedIn-Version": "202405",
          "X-Restli-Protocol-Version": "2.0.0",
        },
      }
    );
    const json = (await res.json().catch(() => ({}))) as {
      reactionSummaries?: Record<string, { count?: number }>;
      commentSummary?: { count?: number; topLevelCount?: number };
      message?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        likes: 0,
        comments: 0,
        shares: 0,
        impressions: 0,
        clicks: 0,
        engagementRate: null,
        errorMessage: `LinkedIn metrics (${res.status}): ${json.message ?? "Unknown"}`,
      };
    }

    const likes = Object.values(json.reactionSummaries ?? {}).reduce(
      (sum, item) => sum + (item.count ?? 0),
      0
    );
    const comments =
      json.commentSummary?.count ?? json.commentSummary?.topLevelCount ?? 0;

    return {
      ok: true,
      likes,
      comments,
      shares: 0,
      impressions: 0,
      clicks: 0,
      engagementRate: null,
    };
  } catch (err) {
    return {
      ok: false,
      likes: 0,
      comments: 0,
      shares: 0,
      impressions: 0,
      clicks: 0,
      engagementRate: null,
      errorMessage:
        err instanceof Error ? err.message : "Failed to fetch live metrics",
    };
  }
}
