import { randomUUID } from "node:crypto";
import { PLATFORM_SPECS } from "@/types/domain";
import { countXWeightedChars, X_MAX_WEIGHT } from "@/lib/x-text";
import type {
  PublishPayload,
  PublishResult,
  SocialPublisherAdapter,
} from "./types";

export class MockDryRunAdapter implements SocialPublisherAdapter {
  async publish(payload: PublishPayload): Promise<PublishResult> {
    const spec = PLATFORM_SPECS[payload.platform];

    if (payload.platform === "x") {
      const weight = countXWeightedChars(payload.captionJp);
      if (weight > X_MAX_WEIGHT) {
        return {
          ok: false,
          mode: "dry_run",
          errorMessage: `X の文字数上限を超過しています (${weight} / ${X_MAX_WEIGHT} ウェイト)。`,
        };
      }
    }

    if (payload.mediaUrls.length > spec.maxImages) {
      return {
        ok: false,
        mode: "dry_run",
        errorMessage: `${spec.label} の最大画像枚数 (${spec.maxImages}枚) を超過しています。`,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 200));

    if (payload.simulateFailure) {
      return {
        ok: false,
        mode: "dry_run",
        errorMessage:
          "[Dry-Run] Simulated platform API error (503 Service Unavailable) — Retry to recover.",
      };
    }

    const shortId = randomUUID().slice(0, 8);
    const externalPostId = `dry_${payload.platform}_${shortId}`;

    return {
      ok: true,
      mode: "dry_run",
      externalPostId,
      externalPostUrl: `/sandbox?platform=${payload.platform}&postId=${externalPostId}`,
    };
  }
}
