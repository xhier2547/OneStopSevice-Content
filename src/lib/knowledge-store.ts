import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const KNOWLEDGE_CATEGORIES = [
  "marketing_playbook",
  "jp_glossary",
  "case_study",
  "client_nda",
] as const;
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number];

export const DATA_CLASSIFICATIONS = [
  "approved_for_media",
  "internal",
  "nda_confidential",
] as const;
export type DataClassification = (typeof DATA_CLASSIFICATIONS)[number];

export interface KnowledgeItem {
  id: string;
  title: string;
  category: KnowledgeCategory;
  classification: DataClassification;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface KnowledgeRow {
  id: string;
  title: string;
  category: KnowledgeCategory;
  classification: DataClassification;
  content: string;
  tags: string[] | null;
  created_at: string;
  updated_at: string;
}

const STORE_DIR = path.join(process.cwd(), ".local-data");
const KNOWLEDGE_FILE = path.join(STORE_DIR, "knowledge-items.json");

const NOW_SEED = "2026-12-24T00:00:00.000Z";
const SEED_ITEMS: KnowledgeItem[] = [
  {
    id: "seed-jp-glossary-1",
    title: "UI/UX表記・敬語ガイド",
    category: "jp_glossary",
    classification: "approved_for_media",
    content:
      "「UI/UX」は半角大文字で統一。過度な煽り表現（絶対・最強・爆売れ）は避け、誠実な「です・ます」調で専門用語は噛み砕いて説明する。",
    tags: ["UI/UX", "敬語", "表記ルール"],
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
  },
  {
    id: "seed-marketing-1",
    title: "alt-design-office.tech コア価値・CTA方針",
    category: "marketing_playbook",
    classification: "approved_for_media",
    content:
      "美しさと実用性の両立、クライアント課題への伴走力が強み。LinkedInは成果と設計思想、Xは1行の気づき、IGは余白と世界観を強調する。",
    tags: ["positioning", "brand", "CTA"],
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
  },
  {
    id: "seed-case-study-1",
    title: "公開可：SaaS管理画面リニューアル事例",
    category: "case_study",
    classification: "approved_for_media",
    content:
      "BtoB SaaSの管理画面ナビゲーションと余白設計を再構築し、主要タスク完了ステップを約40%削減。社名は非公開表現（「BtoB向けSaaS企業様」）で発信可能。",
    tags: ["SaaS", "Case Study", "40%削減"],
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
  },
  {
    id: "seed-nda-1",
    title: "Confidential Client Alpha",
    category: "client_nda",
    classification: "nda_confidential",
    content:
      "NDA対象サンプル：公開前プロジェクト名・契約金額・社内検証URLはSNSへ絶対に記載しないこと。",
    tags: ["Project Alpha", "SecretClientCorp"],
    createdAt: NOW_SEED,
    updatedAt: NOW_SEED,
  },
];

let memoryItems: KnowledgeItem[] = [...SEED_ITEMS];

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("knowledge_items")
  );
}

function mapRow(r: KnowledgeRow): KnowledgeItem {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    classification: r.classification,
    content: r.content,
    tags: r.tags ?? [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function readLocalItems(): Promise<KnowledgeItem[]> {
  try {
    const raw = await readFile(KNOWLEDGE_FILE, "utf8");
    const parsed = JSON.parse(raw) as KnowledgeItem[];
    if (Array.isArray(parsed)) {
      memoryItems = parsed;
      return parsed;
    }
    return [...memoryItems];
  } catch {
    return [...memoryItems];
  }
}

async function writeLocalItems(items: KnowledgeItem[]): Promise<void> {
  memoryItems = items;
  try {
    await mkdir(STORE_DIR, { recursive: true });
    await writeFile(KNOWLEDGE_FILE, JSON.stringify(items, null, 2), "utf8");
  } catch {
    // Read-only serverless filesystem fallback
  }
}

export async function listKnowledgeItems(): Promise<{
  items: KnowledgeItem[];
  source: "supabase" | "local" | "fallback";
}> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data, error } = await sb
      .from("knowledge_items")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!error && data) {
      return {
        items: (data as KnowledgeRow[]).map(mapRow),
        source: "supabase",
      };
    }

    if (error && !isMissingTableError(error)) {
      console.warn("[knowledge-store] list error:", error.message);
    }

    return {
      items: await readLocalItems(),
      source: "fallback",
    };
  }

  return {
    items: await readLocalItems(),
    source: "local",
  };
}

export async function createKnowledgeItem(input: {
  title: string;
  category: KnowledgeCategory;
  classification: DataClassification;
  content: string;
  tags: string[];
}): Promise<{ item: KnowledgeItem; source: "supabase" | "local" | "fallback" }> {
  const now = new Date().toISOString();
  const id = randomUUID();

  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data, error } = await sb
      .from("knowledge_items")
      .insert({
        id,
        title: input.title,
        category: input.category,
        classification: input.classification,
        content: input.content,
        tags: input.tags,
      })
      .select("*")
      .single();

    if (!error && data) {
      return { item: mapRow(data as KnowledgeRow), source: "supabase" };
    }

    if (error && !isMissingTableError(error)) {
      throw new Error(error.message);
    }
  }

  const current = await readLocalItems();
  const created: KnowledgeItem = {
    id,
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  await writeLocalItems([created, ...current]);
  return {
    item: created,
    source: isSupabaseAdminConfigured() ? "fallback" : "local",
  };
}

export async function updateKnowledgeItem(
  id: string,
  patch: Partial<
    Pick<
      KnowledgeItem,
      "title" | "category" | "classification" | "content" | "tags"
    >
  >
): Promise<KnowledgeItem | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data, error } = await sb
      .from("knowledge_items")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (!error && data) {
      return mapRow(data as KnowledgeRow);
    }

    if (error && !isMissingTableError(error)) {
      return null;
    }
  }

  const current = await readLocalItems();
  const idx = current.findIndex((i) => i.id === id);
  if (idx < 0) return null;

  const updated: KnowledgeItem = {
    ...current[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const next = [...current];
  next[idx] = updated;
  await writeLocalItems(next);
  return updated;
}

export async function deleteKnowledgeItem(id: string): Promise<boolean> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { error } = await sb.from("knowledge_items").delete().eq("id", id);
    if (!error) return true;
    if (!isMissingTableError(error)) return false;
  }

  const current = await readLocalItems();
  const next = current.filter((i) => i.id !== id);
  if (next.length === current.length) return false;
  await writeLocalItems(next);
  return true;
}

/**
 * STRICTLY returns only Approved-for-Media entries.
 * Internal and NDA/Confidential items are NEVER injected into AI prompts.
 */
export async function getApprovedKnowledgeContext(
  maxItems = 6
): Promise<string[]> {
  try {
    const { items } = await listKnowledgeItems();
    return items
      .filter((item) => item.classification === "approved_for_media")
      .slice(0, maxItems)
      .map((item) => {
        const snippet = item.content.replace(/\s+/g, " ").trim().slice(0, 220);
        return `[${item.category}] ${item.title}: ${snippet}`;
      });
  } catch {
    return [];
  }
}

/**
 * Returns sensitive terms (titles + tags) from NDA / Confidential entries
 * so the Pre-Publish Leak Scanner can flag them before posting.
 */
export async function getNdaRestrictedTerms(): Promise<string[]> {
  try {
    const { items } = await listKnowledgeItems();
    const seen = new Set<string>();
    const terms: string[] = [];

    for (const item of items) {
      if (
        item.classification !== "nda_confidential" &&
        item.category !== "client_nda"
      ) {
        continue;
      }
      for (const raw of [item.title, ...item.tags]) {
        const clean = raw.trim();
        if (clean.length < 3) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        terms.push(clean);
      }
    }

    return terms;
  } catch {
    return [];
  }
}
