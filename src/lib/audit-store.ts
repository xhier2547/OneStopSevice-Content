import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export interface AuditLogRecord {
  id: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  summary: string;
  created_at: string;
}

const STORE_DIR = path.join(process.cwd(), ".local-data");
const AUDIT_FILE = path.join(STORE_DIR, "audit-logs.json");
const MAX_LOCAL_LOGS = 200;

let memoryLogs: AuditLogRecord[] = [];

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("audit_logs")
  );
}

function mapRow(r: AuditLogRow): AuditLogRecord {
  return {
    id: r.id,
    actor: r.actor,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    summary: r.summary,
    createdAt: r.created_at,
  };
}

async function readLocalLogs(): Promise<AuditLogRecord[]> {
  try {
    const raw = await readFile(AUDIT_FILE, "utf8");
    const parsed = JSON.parse(raw) as AuditLogRecord[];
    if (Array.isArray(parsed)) {
      memoryLogs = parsed;
      return parsed;
    }
    return [...memoryLogs];
  } catch {
    return [...memoryLogs];
  }
}

async function writeLocalLogs(logs: AuditLogRecord[]): Promise<void> {
  const trimmed = logs.slice(0, MAX_LOCAL_LOGS);
  memoryLogs = trimmed;
  try {
    await mkdir(STORE_DIR, { recursive: true });
    await writeFile(AUDIT_FILE, JSON.stringify(trimmed, null, 2), "utf8");
  } catch {
    // Read-only serverless filesystem fallback
  }
}

export async function recordAuditLog(entry: {
  actor?: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  summary: string;
}): Promise<void> {
  try {
    const id = randomUUID();
    const actor = entry.actor?.trim() || "team";
    const targetId = entry.targetId ?? null;
    const createdAt = new Date().toISOString();

    if (isSupabaseAdminConfigured()) {
      const sb = createAdminSupabaseClient();
      const { error } = await sb.from("audit_logs").insert({
        id,
        actor,
        action: entry.action,
        target_type: entry.targetType,
        target_id: targetId,
        summary: entry.summary,
      });

      if (!error) return;

      if (!isMissingTableError(error)) {
        console.warn("[audit-store] insert error:", error.message);
      }
    }

    const current = await readLocalLogs();
    const record: AuditLogRecord = {
      id,
      actor,
      action: entry.action,
      targetType: entry.targetType,
      targetId,
      summary: entry.summary,
      createdAt,
    };
    await writeLocalLogs([record, ...current]);
  } catch (err) {
    console.warn(
      "[audit-store] recordAuditLog failed:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function listAuditLogs(limit = 50): Promise<{
  logs: AuditLogRecord[];
  source: "supabase" | "local" | "fallback";
}> {
  if (isSupabaseAdminConfigured()) {
    try {
      const sb = createAdminSupabaseClient();
      const { data, error } = await sb
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (!error && data) {
        return {
          logs: (data as AuditLogRow[]).map(mapRow),
          source: "supabase",
        };
      }

      if (error && !isMissingTableError(error)) {
        console.warn("[audit-store] list error:", error.message);
      }
    } catch (err) {
      console.warn(
        "[audit-store] listAuditLogs failed:",
        err instanceof Error ? err.message : String(err)
      );
    }

    const local = await readLocalLogs();
    return {
      logs: local.slice(0, limit),
      source: "fallback",
    };
  }

  const local = await readLocalLogs();
  return {
    logs: local.slice(0, limit),
    source: "local",
  };
}
