import { readMediaBuffer } from "@/lib/storage";
import type {
  PublishPayload,
  PublishResult,
  SocialPublisherAdapter,
} from "./types";

function buildFullCaption(payload: PublishPayload): string {
  const tags = payload.hashtags.join(" ").trim();
  if (!tags) return payload.captionJp;
  if (payload.captionJp.includes(payload.hashtags[0] ?? "___")) {
    return payload.captionJp;
  }
  return `${payload.captionJp}\n\n${tags}`;
}

export class LinkedInLiveAdapter implements SocialPublisherAdapter {
  async publish(payload: PublishPayload): Promise<PublishResult> {
    if (!payload.accessToken || !payload.accountId) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          "LinkedIn の Access Token または Author URN (urn:li:person:... / urn:li:organization:...) が未設定です。",
      };
    }

    try {
      const res = await fetch("https://api.linkedin.com/rest/posts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${payload.accessToken}`,
          "Content-Type": "application/json",
          "X-Restli-Protocol-Version": "2.0.0",
          "LinkedIn-Version": "202405",
        },
        body: JSON.stringify({
          author: payload.accountId,
          commentary: buildFullCaption(payload),
          visibility: "PUBLIC",
          distribution: {
            feedDistribution: "MAIN_FEED",
            targetEntities: [],
            thirdPartyDistributionChannels: [],
          },
          lifecycleState: "PUBLISHED",
          isReshareDisabledByAuthor: false,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        return {
          ok: false,
          mode: "live",
          errorMessage: `LinkedIn API error (${res.status}): ${text.slice(0, 240)}`,
        };
      }

      const postId = res.headers.get("x-restli-id") ?? `li_${Date.now()}`;
      return {
        ok: true,
        mode: "live",
        externalPostId: postId,
        externalPostUrl: `https://www.linkedin.com/feed/update/${postId}/`,
      };
    } catch (err) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          err instanceof Error ? err.message : "LinkedIn publish request failed",
      };
    }
  }
}

export class XLiveAdapter implements SocialPublisherAdapter {
  async publish(payload: PublishPayload): Promise<PublishResult> {
    if (!payload.accessToken) {
      return {
        ok: false,
        mode: "live",
        errorMessage: "X の OAuth 2.0 Access Token が未設定です。",
      };
    }

    try {
      const res = await fetch("https://api.twitter.com/2/tweets", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${payload.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: payload.captionJp,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        data?: { id?: string };
        detail?: string;
        title?: string;
      };

      if (!res.ok || !json.data?.id) {
        return {
          ok: false,
          mode: "live",
          errorMessage: `X API error (${res.status}): ${json.detail ?? json.title ?? "Failed to post tweet"}`,
        };
      }

      return {
        ok: true,
        mode: "live",
        externalPostId: json.data.id,
        externalPostUrl: `https://x.com/i/web/status/${json.data.id}`,
      };
    } catch (err) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          err instanceof Error ? err.message : "X publish request failed",
      };
    }
  }
}

export class FacebookLiveAdapter implements SocialPublisherAdapter {
  async publish(payload: PublishPayload): Promise<PublishResult> {
    if (!payload.accessToken || !payload.accountId) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          "Facebook Page の Access Token または Page ID が未設定です。",
      };
    }

    try {
      const firstKey = payload.mediaKeys?.[0];
      const isImageKey =
        Boolean(firstKey) &&
        !/\.(mp4|webm|mov)$/i.test(firstKey ?? "");

      let res: Response;
      if (firstKey && isImageKey) {
        const buffer = await readMediaBuffer(firstKey);
        const form = new FormData();
        form.append(
          "source",
          new Blob([new Uint8Array(buffer)], { type: "image/jpeg" }),
          "post.jpg"
        );
        form.append("caption", buildFullCaption(payload));
        form.append("access_token", payload.accessToken);

        res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/photos`,
          {
            method: "POST",
            body: form,
          }
        );
      } else {
        const params = new URLSearchParams({
          message: buildFullCaption(payload),
          access_token: payload.accessToken,
        });

        res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/feed`,
          {
            method: "POST",
            body: params,
          }
        );
      }

      const json = (await res.json().catch(() => ({}))) as {
        id?: string;
        post_id?: string;
        error?: { message?: string };
      };

      const publishedId = json.post_id ?? json.id;
      if (!res.ok || !publishedId) {
        return {
          ok: false,
          mode: "live",
          errorMessage: `Facebook Graph API error (${res.status}): ${json.error?.message ?? "Unknown error"}`,
        };
      }

      return {
        ok: true,
        mode: "live",
        externalPostId: publishedId,
        externalPostUrl: `https://www.facebook.com/${publishedId}`,
      };
    } catch (err) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          err instanceof Error ? err.message : "Facebook publish request failed",
      };
    }
  }
}

export class InstagramLiveAdapter implements SocialPublisherAdapter {
  async publish(payload: PublishPayload): Promise<PublishResult> {
    if (!payload.accessToken || !payload.accountId) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          "Instagram Business/Creator Account ID または Access Token が未設定です。",
      };
    }

    const firstImage = payload.mediaUrls[0];
    if (!firstImage || !/^https:\/\//i.test(firstImage)) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          "Instagram Live 投稿には Public HTTPS 画像URL（Cloudflare R2等）が必要です。",
      };
    }

    try {
      const containerParams = new URLSearchParams({
        image_url: firstImage,
        caption: buildFullCaption(payload),
        access_token: payload.accessToken,
      });

      const containerRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/media`,
        {
          method: "POST",
          body: containerParams,
        }
      );

      const containerJson = (await containerRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };

      if (!containerRes.ok || !containerJson.id) {
        return {
          ok: false,
          mode: "live",
          errorMessage: `Instagram container error (${containerRes.status}): ${containerJson.error?.message ?? "Unknown error"}`,
        };
      }

      const publishParams = new URLSearchParams({
        creation_id: containerJson.id,
        access_token: payload.accessToken,
      });

      const publishRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/media_publish`,
        {
          method: "POST",
          body: publishParams,
        }
      );

      const publishJson = (await publishRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };

      if (!publishRes.ok || !publishJson.id) {
        return {
          ok: false,
          mode: "live",
          errorMessage: `Instagram publish error (${publishRes.status}): ${publishJson.error?.message ?? "Unknown error"}`,
        };
      }

      return {
        ok: true,
        mode: "live",
        externalPostId: publishJson.id,
        externalPostUrl: `https://www.instagram.com/p/${publishJson.id}/`,
      };
    } catch (err) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          err instanceof Error ? err.message : "Instagram publish request failed",
      };
    }
  }
}
