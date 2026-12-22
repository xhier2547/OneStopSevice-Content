import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_BRAND_GUIDELINES,
  DEFAULT_BRAND_GUIDELINES_ID,
} from "@/lib/brand-defaults";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import type { BrandGuidelines, Platform } from "@/types/domain";

const STORE_DIR = path.join(process.cwd(), ".local-data");
const BRAND_FILE = path.join(STORE_DIR, "brand-guidelines.json");
const MAX_EXAMPLE_POSTS = 10;

interface BrandGuidelinesRow {
  id: string;
  brand_name: string;
  brand_description_jp: string;
  core_tone_rules_jp: string;
  ng_words: string[] | null;
  brand_colors: BrandGuidelines["brandColors"] | null;
  platform_rules: BrandGuidelines["platformRules"] | null;
  updated_at: string;
}

function mapRowToDomain(row: BrandGuidelinesRow): BrandGuidelines {
  return {
    id: row.id,
    brandName: row.brand_name,
    brandDescriptionJp: row.brand_description_jp,
    coreToneRulesJp: row.core_tone_rules_jp,
    ngWords: row.ng_words ?? [],
    brandColors: row.brand_colors ?? DEFAULT_BRAND_GUIDELINES.brandColors,
    platformRules: row.platform_rules ?? DEFAULT_BRAND_GUIDELINES.platformRules,
    updatedAt: row.updated_at,
  };
}

export async function getBrandGuidelines(): Promise<{
  data: BrandGuidelines;
  source: "supabase" | "local" | "fallback";
}> {
  if (isSupabaseAdminConfigured()) {
    const supabase = createAdminSupabaseClient();
    const { data, error } = await supabase
      .from("brand_guidelines")
      .select("*")
      .eq("id", DEFAULT_BRAND_GUIDELINES_ID)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      return { data: DEFAULT_BRAND_GUIDELINES, source: "fallback" };
    }

    return {
      data: mapRowToDomain(data as BrandGuidelinesRow),
      source: "supabase",
    };
  }

  try {
    const raw = await readFile(BRAND_FILE, "utf8");
    const parsed = JSON.parse(raw) as BrandGuidelines;
    return { data: parsed, source: "local" };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return { data: DEFAULT_BRAND_GUIDELINES, source: "fallback" };
    }
    throw err;
  }
}

export async function saveBrandGuidelines(
  payload: BrandGuidelines
): Promise<{ data: BrandGuidelines; source: "supabase" | "local" }> {
  if (isSupabaseAdminConfigured()) {
    const supabase = createAdminSupabaseClient();
    const { data, error } = await supabase
      .from("brand_guidelines")
      .upsert(
        {
          id: payload.id ?? DEFAULT_BRAND_GUIDELINES_ID,
          brand_name: payload.brandName,
          brand_description_jp: payload.brandDescriptionJp,
          core_tone_rules_jp: payload.coreToneRulesJp,
          ng_words: payload.ngWords,
          brand_colors: payload.brandColors,
          platform_rules: payload.platformRules,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to save brand guidelines");
    }

    return {
      data: mapRowToDomain(data as BrandGuidelinesRow),
      source: "supabase",
    };
  }

  const next: BrandGuidelines = {
    ...payload,
    id: payload.id ?? DEFAULT_BRAND_GUIDELINES_ID,
    updatedAt: new Date().toISOString(),
  };
  await mkdir(STORE_DIR, { recursive: true });
  await writeFile(BRAND_FILE, JSON.stringify(next, null, 2), "utf8");
  return { data: next, source: "local" };
}

export async function appendBrandExample(
  platform: Platform,
  caption: string
): Promise<{
  data: BrandGuidelines;
  added: boolean;
  totalExamples: number;
}> {
  const { data: current } = await getBrandGuidelines();
  const normalized = caption.trim();
  const existing = current.platformRules[platform].examplePosts ?? [];

  if (existing.some((item) => item.trim() === normalized)) {
    return {
      data: current,
      added: false,
      totalExamples: existing.length,
    };
  }

  const nextExamples = [...existing, normalized].slice(-MAX_EXAMPLE_POSTS);
  const updated: BrandGuidelines = {
    ...current,
    platformRules: {
      ...current.platformRules,
      [platform]: {
        ...current.platformRules[platform],
        examplePosts: nextExamples,
      },
    },
  };

  const saved = await saveBrandGuidelines(updated);
  return {
    data: saved.data,
    added: true,
    totalExamples: nextExamples.length,
  };
}
