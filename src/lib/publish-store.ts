import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PLATFORMS, type Platform } from "@/types/domain";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export type ConnectionStatus = "disconnected" | "connected" | "expired" | "error";
export type AccountType = "personal_test" | "company" | "sandbox";

export interface SocialConnectionRecord {
  platform: Platform;
  status: ConnectionStatus;
  accountType: AccountType;
  accountName: string | null;
  externalAccountId: string | null;
  accessTokenEnc: string | null;
  refreshTokenEnc: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export interface SafeSocialConnection {
  platform: Platform;
  status: ConnectionStatus;
  accountType: AccountType;
  accountName: string | null;
  externalAccountId: string | null;
  hasToken: boolean;
  hasRefreshToken: boolean;
  expiresAt: string | null;
  updatedAt: string;
}

export interface PublishLogRecord {
  id: string;
  campaignId: string;
  campaignTitle: string;
  platform: Platform;
  mode: "dry_run" | "live";
  status: "published" | "failed";
  externalPostId: string | null;
  externalPostUrl: string | null;
  errorMessage: string | null;
  mediaCount: number;
  executedAt: string;
}

const STORE_DIR = path.join(process.cwd(), ".local-data");
const CONNECTIONS_FILE = path.join(STORE_DIR, "connections.json");
const LOGS_FILE = path.join(STORE_DIR, "publish-logs.json");

function defaultConnection(platform: Platform): SocialConnectionRecord {
  return {
    platform,
    status: "disconnected",
    accountType: "sandbox",
    accountName: null,
    externalAccountId: null,
    accessTokenEnc: null,
    refreshTokenEnc: null,
    expiresAt: null,
    updatedAt: new Date(0).toISOString(),
  };
}

export function toSafeConnection(
  record: SocialConnectionRecord
): SafeSocialConnection {
  return {
    platform: record.platform,
    status: record.status,
    accountType: record.accountType,
    accountName: record.accountName,
    externalAccountId: record.externalAccountId,
    hasToken: Boolean(record.accessTokenEnc),
    hasRefreshToken: Boolean(record.refreshTokenEnc),
    expiresAt: record.expiresAt,
    updatedAt: record.updatedAt,
  };
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return fallback;
    throw err;
  }
}

async function writeJsonFile<T>(filePath: string, data: T): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

interface ConnectionRow {
  platform: Platform;
  status: ConnectionStatus;
  account_type?: AccountType | null;
  account_name: string | null;
  external_account_id: string | null;
  access_token_enc: string | null;
  refresh_token_enc?: string | null;
  expires_at: string | null;
  updated_at: string;
}

interface PublishLogRow {
  id: string;
  campaign_id: string;
  campaign_title: string;
  platform: Platform;
  mode: "dry_run" | "live";
  status: "published" | "failed";
  external_post_id: string | null;
  external_post_url: string | null;
  error_message: string | null;
  media_count: number;
  executed_at: string;
}

const mapConnectionRow = (r: ConnectionRow): SocialConnectionRecord => ({
  platform: r.platform,
  status: r.status,
  accountType: r.account_type ?? "sandbox",
  accountName: r.account_name,
  externalAccountId: r.external_account_id,
  accessTokenEnc: r.access_token_enc,
  refreshTokenEnc: r.refresh_token_enc ?? null,
  expiresAt: r.expires_at,
  updatedAt: r.updated_at,
});

const mapLogRow = (r: PublishLogRow): PublishLogRecord => ({
  id: r.id,
  campaignId: r.campaign_id,
  campaignTitle: r.campaign_title,
  platform: r.platform,
  mode: r.mode,
  status: r.status,
  externalPostId: r.external_post_id,
  externalPostUrl: r.external_post_url,
  errorMessage: r.error_message,
  mediaCount: r.media_count,
  executedAt: r.executed_at,
});

export async function listConnections(): Promise<SocialConnectionRecord[]> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data } = await sb.from("social_connections").select("*");
    const rows = (data ?? []) as ConnectionRow[];
    return PLATFORMS.map((platform) => {
      const found = rows.find((r) => r.platform === platform);
      return found ? mapConnectionRow(found) : defaultConnection(platform);
    });
  }

  const stored = await readJsonFile<SocialConnectionRecord[]>(CONNECTIONS_FILE, []);
  return PLATFORMS.map((platform) => {
    const found = stored.find((c) => c.platform === platform);
    return found ?? defaultConnection(platform);
  });
}

export async function getConnection(
  platform: Platform
): Promise<SocialConnectionRecord> {
  const all = await listConnections();
  return all.find((c) => c.platform === platform) ?? defaultConnection(platform);
}

export async function upsertConnection(
  platform: Platform,
  patch: Partial<Omit<SocialConnectionRecord, "platform" | "updatedAt">>
): Promise<SocialConnectionRecord> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const existing = await getConnection(platform);
    const merged: SocialConnectionRecord = {
      ...existing,
      ...patch,
      platform,
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await sb
      .from("social_connections")
      .upsert(
        {
          platform,
          status: merged.status,
          account_type: merged.accountType,
          account_name: merged.accountName,
          external_account_id: merged.externalAccountId,
          access_token_enc: merged.accessTokenEnc,
          refresh_token_enc: merged.refreshTokenEnc ?? null,
          expires_at: merged.expiresAt,
        },
        { onConflict: "platform" }
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Supabase upsertConnection: ${error?.message ?? "Failed"}`);
    }
    return mapConnectionRow(data as ConnectionRow);
  }

  const all = await listConnections();
  const now = new Date().toISOString();
  const next = all.map((item) => {
    if (item.platform !== platform) return item;
    return {
      ...item,
      ...patch,
      platform,
      updatedAt: now,
    };
  });
  await writeJsonFile(CONNECTIONS_FILE, next);
  return next.find((c) => c.platform === platform)!;
}

export async function disconnectPlatform(
  platform: Platform
): Promise<SocialConnectionRecord> {
  return upsertConnection(platform, {
    status: "disconnected",
    accountName: null,
    externalAccountId: null,
    accessTokenEnc: null,
    refreshTokenEnc: null,
    expiresAt: null,
  });
}

export async function listPublishLogs(limit = 30): Promise<PublishLogRecord[]> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data } = await sb
      .from("publish_logs")
      .select("*")
      .order("executed_at", { ascending: false })
      .limit(limit);
    return ((data ?? []) as PublishLogRow[]).map(mapLogRow);
  }

  const logs = await readJsonFile<PublishLogRecord[]>(LOGS_FILE, []);
  return logs
    .sort(
      (a, b) =>
        new Date(b.executedAt).getTime() - new Date(a.executedAt).getTime()
    )
    .slice(0, limit);
}

export async function appendPublishLog(
  entry: PublishLogRecord
): Promise<PublishLogRecord> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { error } = await sb.from("publish_logs").insert({
      id: entry.id,
      campaign_id: entry.campaignId,
      campaign_title: entry.campaignTitle,
      platform: entry.platform,
      mode: entry.mode,
      status: entry.status,
      external_post_id: entry.externalPostId,
      external_post_url: entry.externalPostUrl,
      error_message: entry.errorMessage,
      media_count: entry.mediaCount,
      executed_at: entry.executedAt,
    });
    if (error) {
      console.warn("[publish-store] Supabase appendPublishLog:", error.message);
    }
    return entry;
  }

  const logs = await readJsonFile<PublishLogRecord[]>(LOGS_FILE, []);
  const next = [entry, ...logs].slice(0, 200);
  await writeJsonFile(LOGS_FILE, next);
  return entry;
}
