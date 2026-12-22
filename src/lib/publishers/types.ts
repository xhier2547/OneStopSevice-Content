import type { Platform } from "@/types/domain";

export interface PublishPayload {
  campaignId: string;
  campaignTitle: string;
  platform: Platform;
  captionJp: string;
  hashtags: string[];
  mediaUrls: string[];
  mediaKeys?: string[];
  accountId?: string | null;
  accessToken?: string | null;
  simulateFailure?: boolean;
}

export interface PublishResult {
  ok: boolean;
  mode: "dry_run" | "live";
  externalPostId?: string;
  externalPostUrl?: string;
  errorMessage?: string;
}

export interface SocialPublisherAdapter {
  publish(payload: PublishPayload): Promise<PublishResult>;
}
