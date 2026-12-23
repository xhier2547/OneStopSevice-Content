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

function isVideoPath(value: string): boolean {
  return /\.(mp4|webm|mov)(\?.*)?$/i.test(value);
}

async function waitForIgContainer(
  containerId: string,
  accessToken: string,
  maxAttempts = 5,
  delayMs = 2000
): Promise<{ ready: boolean; errorMessage?: string }> {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`
    );
    const json = (await res.json().catch(() => ({}))) as {
      status_code?: string;
      status?: string;
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ready: false,
        errorMessage: `IG status check error (${res.status}): ${json.error?.message ?? "Unknown"}`,
      };
    }

    const code = json.status_code ?? "FINISHED";
    if (code === "FINISHED" || code === "PUBLISHED") {
      return { ready: true };
    }
    if (code === "ERROR" || code === "EXPIRED") {
      return {
        ready: false,
        errorMessage: `IG media container ${code}: ${json.status ?? "Processing failed"}`,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  return { ready: true };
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

    const headers = {
      Authorization: `Bearer ${payload.accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": "202405",
    };

    try {
      const imageUrns: string[] = [];
      const imageKeys = (payload.mediaKeys ?? [])
        .filter((k) => !isVideoPath(k))
        .slice(0, 9);

      for (const key of imageKeys) {
        const initRes = await fetch(
          "https://api.linkedin.com/rest/images?action=initializeUpload",
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              initializeUploadRequest: { owner: payload.accountId },
            }),
          }
        );

        const initJson = (await initRes.json().catch(() => ({}))) as {
          value?: { uploadUrl?: string; image?: string };
        };

        if (initRes.ok && initJson.value?.uploadUrl && initJson.value?.image) {
          const buffer = await readMediaBuffer(key);
          const putRes = await fetch(initJson.value.uploadUrl, {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${payload.accessToken}`,
              "Content-Type": "image/jpeg",
            },
            body: new Uint8Array(buffer),
          });
          if (putRes.ok) {
            imageUrns.push(initJson.value.image);
          }
        }
      }

      const body: Record<string, unknown> = {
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
      };

      if (imageUrns.length === 1) {
        body.content = {
          media: {
            title: payload.campaignTitle,
            id: imageUrns[0],
          },
        };
      } else if (imageUrns.length >= 2) {
        body.content = {
          multiImage: {
            images: imageUrns.map((id, idx) => ({
              id,
              altText: `${payload.campaignTitle} (${idx + 1}/${imageUrns.length})`,
            })),
          },
        };
      }

      const res = await fetch("https://api.linkedin.com/rest/posts", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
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
      const mediaIds: string[] = [];
      const imageKeys = (payload.mediaKeys ?? [])
        .filter((k) => !isVideoPath(k))
        .slice(0, 4);

      for (const key of imageKeys) {
        try {
          const buffer = await readMediaBuffer(key);
          const form = new FormData();
          form.append(
            "media",
            new Blob([new Uint8Array(buffer)], { type: "image/jpeg" }),
            "image.jpg"
          );
          form.append("media_category", "tweet_image");

          const uploadRes = await fetch("https://api.x.com/2/media/upload", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${payload.accessToken}`,
            },
            body: form,
          });

          if (!uploadRes.ok) {
            // Gracefully fall back to text-only if token lacks media.write scope
            console.warn(
              `[XLiveAdapter] media upload skipped (${uploadRes.status})`
            );
            break;
          }

          const uploadJson = (await uploadRes.json().catch(() => ({}))) as {
            data?: { id?: string };
          };
          if (uploadJson.data?.id) {
            mediaIds.push(uploadJson.data.id);
          }
        } catch (err) {
          console.warn("[XLiveAdapter] media upload error:", err);
          break;
        }
      }

      const tweetPayload: Record<string, unknown> = {
        text: payload.captionJp,
      };
      if (mediaIds.length > 0) {
        tweetPayload.media = { media_ids: mediaIds };
      }

      const res = await fetch("https://api.twitter.com/2/tweets", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${payload.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(tweetPayload),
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
      const imageKeys = (payload.mediaKeys ?? [])
        .filter((k) => !isVideoPath(k))
        .slice(0, 10);

      let res: Response;
      if (imageKeys.length > 1) {
        const mediaFbIds: string[] = [];
        for (const key of imageKeys) {
          const buffer = await readMediaBuffer(key);
          const form = new FormData();
          form.append(
            "source",
            new Blob([new Uint8Array(buffer)], { type: "image/jpeg" }),
            "post.jpg"
          );
          form.append("published", "false");
          form.append("access_token", payload.accessToken);

          const uploadRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/photos`,
            {
              method: "POST",
              body: form,
            }
          );

          const uploadJson = (await uploadRes.json().catch(() => ({}))) as {
            id?: string;
            error?: { message?: string };
          };

          if (!uploadRes.ok || !uploadJson.id) {
            return {
              ok: false,
              mode: "live",
              errorMessage: `Facebook photo upload error (${uploadRes.status}): ${uploadJson.error?.message ?? "Unknown error"}`,
            };
          }
          mediaFbIds.push(uploadJson.id);
        }

        const params = new URLSearchParams({
          message: buildFullCaption(payload),
          access_token: payload.accessToken,
        });
        mediaFbIds.forEach((fbId, idx) => {
          params.append(
            `attached_media[${idx}]`,
            JSON.stringify({ media_fbid: fbId })
          );
        });

        res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}/feed`,
          {
            method: "POST",
            body: params,
          }
        );
      } else if (imageKeys.length === 1) {
        const buffer = await readMediaBuffer(imageKeys[0]);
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

      // Best-effort lookup of canonical permalink_url from Facebook
      let externalPostUrl = `https://www.facebook.com/${publishedId}`;
      try {
        const permalinkRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(publishedId)}?fields=permalink_url&access_token=${encodeURIComponent(payload.accessToken)}`
        );
        if (permalinkRes.ok) {
          const permalinkJson = (await permalinkRes.json().catch(() => ({}))) as {
            permalink_url?: string;
          };
          if (permalinkJson.permalink_url) {
            externalPostUrl = permalinkJson.permalink_url;
          }
        }
      } catch {
        // Fallback to standard URL
      }

      return {
        ok: true,
        mode: "live",
        externalPostId: publishedId,
        externalPostUrl,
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

    const httpsUrls = payload.mediaUrls.filter((u) => /^https:\/\//i.test(u));
    if (httpsUrls.length === 0) {
      return {
        ok: false,
        mode: "live",
        errorMessage:
          "Instagram Live 投稿には Public HTTPS メディアURL（Cloudflare R2等）が必要です。",
      };
    }

    const caption = buildFullCaption(payload);
    const baseEndpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(payload.accountId)}`;

    try {
      let creationId: string | undefined;

      if (httpsUrls.length === 1 && isVideoPath(httpsUrls[0])) {
        // Reels video container
        const res = await fetch(`${baseEndpoint}/media`, {
          method: "POST",
          body: new URLSearchParams({
            media_type: "REELS",
            video_url: httpsUrls[0],
            caption,
            access_token: payload.accessToken,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          id?: string;
          error?: { message?: string };
        };
        if (!res.ok || !json.id) {
          return {
            ok: false,
            mode: "live",
            errorMessage: `Instagram Reels container error (${res.status}): ${json.error?.message ?? "Unknown error"}`,
          };
        }
        creationId = json.id;
      } else if (httpsUrls.length > 1) {
        // Carousel (up to 10 images)
        const childIds: string[] = [];
        for (const imgUrl of httpsUrls.slice(0, 10)) {
          const childRes = await fetch(`${baseEndpoint}/media`, {
            method: "POST",
            body: new URLSearchParams({
              image_url: imgUrl,
              is_carousel_item: "true",
              access_token: payload.accessToken,
            }),
          });
          const childJson = (await childRes.json().catch(() => ({}))) as {
            id?: string;
            error?: { message?: string };
          };
          if (!childRes.ok || !childJson.id) {
            return {
              ok: false,
              mode: "live",
              errorMessage: `Instagram carousel item error (${childRes.status}): ${childJson.error?.message ?? "Unknown error"}`,
            };
          }
          childIds.push(childJson.id);
        }

        const parentRes = await fetch(`${baseEndpoint}/media`, {
          method: "POST",
          body: new URLSearchParams({
            media_type: "CAROUSEL",
            children: childIds.join(","),
            caption,
            access_token: payload.accessToken,
          }),
        });
        const parentJson = (await parentRes.json().catch(() => ({}))) as {
          id?: string;
          error?: { message?: string };
        };
        if (!parentRes.ok || !parentJson.id) {
          return {
            ok: false,
            mode: "live",
            errorMessage: `Instagram carousel container error (${parentRes.status}): ${parentJson.error?.message ?? "Unknown error"}`,
          };
        }
        creationId = parentJson.id;
      } else {
        // Single image container
        const res = await fetch(`${baseEndpoint}/media`, {
          method: "POST",
          body: new URLSearchParams({
            image_url: httpsUrls[0],
            caption,
            access_token: payload.accessToken,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          id?: string;
          error?: { message?: string };
        };
        if (!res.ok || !json.id) {
          return {
            ok: false,
            mode: "live",
            errorMessage: `Instagram container error (${res.status}): ${json.error?.message ?? "Unknown error"}`,
          };
        }
        creationId = json.id;
      }

      const statusCheck = await waitForIgContainer(
        creationId,
        payload.accessToken
      );
      if (!statusCheck.ready) {
        return {
          ok: false,
          mode: "live",
          errorMessage: statusCheck.errorMessage ?? "Instagram container failed",
        };
      }

      const publishRes = await fetch(`${baseEndpoint}/media_publish`, {
        method: "POST",
        body: new URLSearchParams({
          creation_id: creationId,
          access_token: payload.accessToken,
        }),
      });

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
