import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PLATFORMS, type Platform } from "@/types/domain";

export type ConnectionStatus = "disconnected" | "connected" | "expired" | "error";
export type AccountType = "personal_test" | "company" | "sandbox";

export interface SocialConnectionRecord {
  platform: Platform;
  status: ConnectionStatus;
  accountType: AccountType;
  accountName: string | null;
  externalAccountId: string | null;
  accessTokenEnc: string | null;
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

export async function listConnections(): Promise<SocialConnectionRecord[]> {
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
    expiresAt: null,
  });
}

export async function listPublishLogs(limit = 30): Promise<PublishLogRecord[]> {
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
  const logs = await readJsonFile<PublishLogRecord[]>(LOGS_FILE, []);
  const next = [entry, ...logs].slice(0, 200);
  await writeJsonFile(LOGS_FILE, next);
  return entry;
}
