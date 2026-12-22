import { NextResponse } from "next/server";
import {
  DEFAULT_BRAND_GUIDELINES,
  DEFAULT_BRAND_GUIDELINES_ID,
} from "@/lib/brand-defaults";
import {
  createServerSupabaseClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { brandGuidelinesSchema, type BrandGuidelines } from "@/types/domain";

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

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({
      data: DEFAULT_BRAND_GUIDELINES,
      source: "fallback",
    });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("brand_guidelines")
      .select("*")
      .eq("id", DEFAULT_BRAND_GUIDELINES_ID)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message, source: "supabase" },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json({
        data: DEFAULT_BRAND_GUIDELINES,
        source: "fallback",
      });
    }

    return NextResponse.json({
      data: mapRowToDomain(data as BrandGuidelinesRow),
      source: "supabase",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load brand guidelines",
        source: "supabase",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = brandGuidelinesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({
      data: {
        ...payload,
        id: payload.id ?? DEFAULT_BRAND_GUIDELINES_ID,
        updatedAt: new Date().toISOString(),
      },
      source: "fallback",
    });
  }

  try {
    const supabase = await createServerSupabaseClient();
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

    if (error) {
      return NextResponse.json(
        { error: error.message, source: "supabase" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      data: mapRowToDomain(data as BrandGuidelinesRow),
      source: "supabase",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save brand guidelines",
        source: "supabase",
      },
      { status: 500 }
    );
  }
}
