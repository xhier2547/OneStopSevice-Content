import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Platform } from "@/types/domain";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export interface PostMetricRecord {
  id: string;
  campaignId: string;
  campaignTitle: string;
  platform: Platform;
  externalPostId: string;
  externalPostUrl: string | null;
  captionPreview: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  clicks: number;
  engagementRate: number | null;
  source: string;
  errorMessage: string | null;
  syncedAt: string;
}

interface PostMetricRow {
  id: string;
  campaign_id: string;
  campaign_title: string;
  platform: Platform;
  external_post_id: string;
  external_post_url: string | null;
  caption_preview: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  clicks: number;
  engagement_rate: number | null;
  source: string;
  error_message: string | null;
  synced_at: string;
}

const STORE_DIR = path.join(process.cwd(), ".local-data");
const METRICS_FILE = path.join(STORE_DIR, "post-metrics.json");

let memoryFallback: PostMetricRecord[] = [];

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("post_metrics")
  );
}

function mapRow(r: PostMetricRow): PostMetricRecord {
  return {
    id: r.id,
    campaignId: r.campaign_id,
    campaignTitle: r.campaign_title,
    platform: r.platform,
    externalPostId: r.external_post_id,
    externalPostUrl: r.external_post_url,
    captionPreview: r.caption_preview,
    likes: r.likes,
    comments: r.comments,
    shares: r.shares,
    impressions: r.impressions,
    clicks: r.clicks,
    engagementRate: r.engagement_rate,
    source: r.source,
    errorMessage: r.error_message,
    syncedAt: r.synced_at,
  };
}

function mergeByKey(
  existing: PostMetricRecord[],
  incoming: PostMetricRecord[]
): PostMetricRecord[] {
  const map = new Map<string, PostMetricRecord>();
  for (const item of existing) {
    map.set(`${item.platform}:${item.externalPostId}`, item);
  }
  for (const item of incoming) {
    map.set(`${item.platform}:${item.externalPostId}`, item);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.syncedAt).getTime() - new Date(a.syncedAt).getTime()
  );
}

async function readLocalMetrics(): Promise<PostMetricRecord[]> {
  try {
    const raw = await readFile(METRICS_FILE, "utf8");
    const parsed = JSON.parse(raw) as PostMetricRecord[];
    memoryFallback = parsed;
    return parsed.sort(
      (a, b) => new Date(b.syncedAt).getTime() - new Date(a.syncedAt).getTime()
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return [...memoryFallback];
    return [...memoryFallback];
  }
}

async function writeLocalMetrics(records: PostMetricRecord[]): Promise<void> {
  const merged = mergeByKey(memoryFallback, records);
  memoryFallback = merged;
  try {
    await mkdir(STORE_DIR, { recursive: true });
    await writeFile(METRICS_FILE, JSON.stringify(merged, null, 2), "utf8");
  } catch {
    // Serverless filesystems (e.g. Vercel) are read-only; keep in-memory cache.
  }
}

export async function listPostMetrics(): Promise<{
  metrics: PostMetricRecord[];
  persistedInDb: boolean;
}> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data, error } = await sb
      .from("post_metrics")
      .select("*")
      .order("synced_at", { ascending: false })
      .limit(200);

    if (!error && data) {
      return {
        metrics: (data as PostMetricRow[]).map(mapRow),
        persistedInDb: true,
      };
    }

    if (error && !isMissingTableError(error)) {
      console.warn("[analytics-store] listPostMetrics error:", error.message);
    }

    return {
      metrics: await readLocalMetrics(),
      persistedInDb: false,
    };
  }

  return {
    metrics: await readLocalMetrics(),
    persistedInDb: false,
  };
}

export async function upsertPostMetrics(
  records: PostMetricRecord[]
): Promise<{ persistedInDb: boolean }> {
  if (records.length === 0) {
    return { persistedInDb: isSupabaseAdminConfigured() };
  }

  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const payload = records.map((r) => ({
      campaign_id: r.campaignId,
      campaign_title: r.campaignTitle,
      platform: r.platform,
      external_post_id: r.externalPostId,
      external_post_url: r.externalPostUrl,
      caption_preview: r.captionPreview,
      likes: r.likes,
      comments: r.comments,
      shares: r.shares,
      impressions: r.impressions,
      clicks: r.clicks,
      engagement_rate: r.engagementRate,
      source: r.source,
      error_message: r.errorMessage,
      synced_at: r.syncedAt,
    }));

    const { error } = await sb
      .from("post_metrics")
      .upsert(payload, { onConflict: "platform,external_post_id" });

    if (!error) {
      return { persistedInDb: true };
    }

    if (!isMissingTableError(error)) {
      console.warn("[analytics-store] upsertPostMetrics error:", error.message);
    }

    await writeLocalMetrics(records);
    return { persistedInDb: false };
  }

  await writeLocalMetrics(records);
  return { persistedInDb: false };
}
