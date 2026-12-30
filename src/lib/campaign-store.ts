import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  Campaign,
  CampaignStatus,
  FitMode,
  MediaAsset,
  OutputLanguage,
  Platform,
  PlatformMediaVariant,
  PlatformPost,
  PublishStatus,
} from "@/types/domain";
import {
  createAdminSupabaseClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export interface CampaignBundle {
  campaign: Campaign;
  mediaAssets: MediaAsset[];
  platformPosts: PlatformPost[];
  mediaVariants: PlatformMediaVariant[];
}

const STORE_DIR = path.join(process.cwd(), ".local-data");
const STORE_FILE = path.join(STORE_DIR, "campaigns.json");

async function readAllBundles(): Promise<CampaignBundle[]> {
  try {
    const raw = await readFile(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CampaignBundle[]) : [];
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return [];
    throw err;
  }
}

async function writeAllBundles(bundles: CampaignBundle[]): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
  await writeFile(STORE_FILE, JSON.stringify(bundles, null, 2), "utf8");
}

export function recomputeCampaignStatus(posts: PlatformPost[]): CampaignStatus {
  const enabled = posts.filter((p) => p.enabled);
  if (enabled.length === 0) return "draft";

  const statuses = enabled.map((p) => p.publishStatus);
  if (statuses.every((s) => s === "published")) return "published";
  if (statuses.some((s) => s === "failed")) return "partial_failed";
  if (statuses.some((s) => s === "publishing")) return "publishing";
  if (statuses.every((s) => s === "scheduled" || s === "published")) {
    return "scheduled";
  }
  if (
    statuses.some(
      (s) => s === "scheduled" || s === "approved" || s === "published"
    )
  ) {
    return "in_review";
  }
  return "in_review";
}

// ---------- Supabase row mappers ----------

interface CampaignRow {
  id: string;
  title: string;
  raw_brief_jp: string;
  campaign_goal: string | null;
  target_url: string | null;
  post_type: Campaign["postType"];
  output_language?: OutputLanguage | null;
  platform_angles?: Partial<Record<Platform, string>> | null;
  status: CampaignStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface MediaAssetRow {
  id: string;
  campaign_id: string;
  r2_key: string;
  mime_type: string;
  media_type?: "image" | "video" | null;
  width: number;
  height: number;
  sort_order: number;
  ai_focal_x: number;
  ai_focal_y: number;
  ai_description_jp: string | null;
  created_at: string;
}

interface PlatformPostRow {
  id: string;
  campaign_id: string;
  platform: Platform;
  enabled: boolean;
  generated_caption_jp: string;
  edited_caption_jp: string;
  hashtags: string[] | null;
  scheduled_at: string | null;
  approved_at: string | null;
  approved_by?: string | null;
  review_notes?: string | null;
  publish_status: PublishStatus;
  external_post_id: string | null;
  external_post_url: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

interface VariantRow {
  id: string;
  platform_post_id: string;
  media_asset_id: string;
  selected: boolean;
  fit_mode: FitMode;
  focal_x: number;
  focal_y: number;
  aspect_ratio: string;
  processed_r2_key: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const mapCampaign = (r: CampaignRow): Campaign => ({
  id: r.id,
  title: r.title,
  rawBriefJp: r.raw_brief_jp,
  campaignGoal: r.campaign_goal,
  targetUrl: r.target_url,
  postType: r.post_type,
  outputLanguage: r.output_language ?? "auto",
  platformAngles: r.platform_angles ?? {},
  status: r.status,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapAsset = (r: MediaAssetRow): MediaAsset => ({
  id: r.id,
  campaignId: r.campaign_id,
  r2Key: r.r2_key,
  mimeType: r.mime_type,
  mediaType: r.media_type ?? (r.mime_type.startsWith("video/") ? "video" : "image"),
  width: r.width,
  height: r.height,
  sortOrder: r.sort_order,
  aiFocalX: r.ai_focal_x,
  aiFocalY: r.ai_focal_y,
  aiDescriptionJp: r.ai_description_jp,
  createdAt: r.created_at,
});

const mapPost = (r: PlatformPostRow): PlatformPost => ({
  id: r.id,
  campaignId: r.campaign_id,
  platform: r.platform,
  enabled: r.enabled,
  generatedCaptionJp: r.generated_caption_jp,
  editedCaptionJp: r.edited_caption_jp,
  hashtags: r.hashtags ?? [],
  scheduledAt: r.scheduled_at,
  approvedAt: r.approved_at,
  approvedBy: r.approved_by ?? null,
  reviewNotes: r.review_notes ?? null,
  publishStatus: r.publish_status,
  externalPostId: r.external_post_id,
  externalPostUrl: r.external_post_url,
  errorMessage: r.error_message,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapVariant = (r: VariantRow): PlatformMediaVariant => ({
  id: r.id,
  platformPostId: r.platform_post_id,
  mediaAssetId: r.media_asset_id,
  selected: r.selected,
  fitMode: r.fit_mode,
  focalX: r.focal_x,
  focalY: r.focal_y,
  aspectRatio: r.aspect_ratio,
  processedR2Key: r.processed_r2_key,
  sortOrder: r.sort_order,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

// ---------- Public Repository API ----------

export async function listCampaigns(): Promise<CampaignBundle[]> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data: campaigns, error } = await sb
      .from("campaigns")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Supabase listCampaigns: ${error.message}`);
    if (!campaigns || campaigns.length === 0) return [];

    const ids = campaigns.map((c) => c.id as string);
    const [{ data: assets }, { data: posts }] = await Promise.all([
      sb
        .from("media_assets")
        .select("*")
        .in("campaign_id", ids)
        .order("sort_order", { ascending: true }),
      sb.from("platform_posts").select("*").in("campaign_id", ids),
    ]);

    const postIds = (posts ?? []).map((p) => p.id as string);
    const { data: variants } =
      postIds.length > 0
        ? await sb
            .from("platform_media_variants")
            .select("*")
            .in("platform_post_id", postIds)
            .order("sort_order", { ascending: true })
        : { data: [] };

    return (campaigns as CampaignRow[]).map((c) => {
      const cPosts = ((posts ?? []) as PlatformPostRow[]).filter(
        (p) => p.campaign_id === c.id
      );
      const cPostIdSet = new Set(cPosts.map((p) => p.id));
      return {
        campaign: mapCampaign(c),
        mediaAssets: ((assets ?? []) as MediaAssetRow[])
          .filter((a) => a.campaign_id === c.id)
          .map(mapAsset),
        platformPosts: cPosts.map(mapPost),
        mediaVariants: ((variants ?? []) as VariantRow[])
          .filter((v) => cPostIdSet.has(v.platform_post_id))
          .map(mapVariant),
      };
    });
  }

  const bundles = await readAllBundles();
  return bundles.sort(
    (a, b) =>
      new Date(b.campaign.createdAt).getTime() -
      new Date(a.campaign.createdAt).getTime()
  );
}

export interface CampaignSummary {
  campaign: Pick<Campaign, "id" | "title" | "rawBriefJp" | "status" | "createdAt">;
  firstAssetKey: string | null;
  mediaCount: number;
  posts: {
    platform: Platform;
    enabled: boolean;
    publishStatus: PublishStatus;
    scheduledAt: string | null;
  }[];
}

export async function listCampaignSummaries(): Promise<CampaignSummary[]> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data: campaigns, error } = await sb
      .from("campaigns")
      .select("id, title, raw_brief_jp, status, created_at")
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Supabase listCampaignSummaries: ${error.message}`);
    if (!campaigns || campaigns.length === 0) return [];

    const ids = campaigns.map((c) => c.id as string);
    const [{ data: assets }, { data: posts }] = await Promise.all([
      sb
        .from("media_assets")
        .select("campaign_id, r2_key, sort_order")
        .in("campaign_id", ids)
        .order("sort_order", { ascending: true }),
      sb
        .from("platform_posts")
        .select("campaign_id, platform, enabled, publish_status, scheduled_at")
        .in("campaign_id", ids),
    ]);

    const assetsByCampaign = new Map<string, { firstKey: string | null; count: number }>();
    for (const a of (assets ?? []) as { campaign_id: string; r2_key: string }[]) {
      const prev = assetsByCampaign.get(a.campaign_id);
      if (!prev) {
        assetsByCampaign.set(a.campaign_id, { firstKey: a.r2_key, count: 1 });
      } else {
        prev.count += 1;
      }
    }

    const postsByCampaign = new Map<
      string,
      CampaignSummary["posts"]
    >();
    for (const p of (posts ?? []) as {
      campaign_id: string;
      platform: Platform;
      enabled: boolean;
      publish_status: PublishStatus;
      scheduled_at: string | null;
    }[]) {
      const list = postsByCampaign.get(p.campaign_id) ?? [];
      list.push({
        platform: p.platform,
        enabled: p.enabled,
        publishStatus: p.publish_status,
        scheduledAt: p.scheduled_at ?? null,
      });
      postsByCampaign.set(p.campaign_id, list);
    }

    return (
      campaigns as {
        id: string;
        title: string;
        raw_brief_jp: string;
        status: CampaignStatus;
        created_at: string;
      }[]
    ).map((c) => {
      const assetInfo = assetsByCampaign.get(c.id);
      return {
        campaign: {
          id: c.id,
          title: c.title,
          rawBriefJp: c.raw_brief_jp,
          status: c.status,
          createdAt: c.created_at,
        },
        firstAssetKey: assetInfo?.firstKey ?? null,
        mediaCount: assetInfo?.count ?? 0,
        posts: postsByCampaign.get(c.id) ?? [],
      };
    });
  }

  const bundles = await readAllBundles();
  return bundles
    .sort(
      (a, b) =>
        new Date(b.campaign.createdAt).getTime() -
        new Date(a.campaign.createdAt).getTime()
    )
    .map((b) => ({
      campaign: {
        id: b.campaign.id,
        title: b.campaign.title,
        rawBriefJp: b.campaign.rawBriefJp,
        status: b.campaign.status,
        createdAt: b.campaign.createdAt,
      },
      firstAssetKey: b.mediaAssets[0]?.r2Key ?? null,
      mediaCount: b.mediaAssets.length,
      posts: b.platformPosts.map((p) => ({
        platform: p.platform,
        enabled: p.enabled,
        publishStatus: p.publishStatus,
        scheduledAt: p.scheduledAt ?? null,
      })),
    }));
}

export async function getCampaignById(
  id: string
): Promise<CampaignBundle | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { data: campaign, error } = await sb
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error || !campaign) return null;

    const [{ data: assets }, { data: posts }] = await Promise.all([
      sb
        .from("media_assets")
        .select("*")
        .eq("campaign_id", id)
        .order("sort_order", { ascending: true }),
      sb.from("platform_posts").select("*").eq("campaign_id", id),
    ]);

    const postIds = (posts ?? []).map((p) => p.id as string);
    const { data: variants } =
      postIds.length > 0
        ? await sb
            .from("platform_media_variants")
            .select("*")
            .in("platform_post_id", postIds)
            .order("sort_order", { ascending: true })
        : { data: [] };

    return {
      campaign: mapCampaign(campaign as CampaignRow),
      mediaAssets: ((assets ?? []) as MediaAssetRow[]).map(mapAsset),
      platformPosts: ((posts ?? []) as PlatformPostRow[]).map(mapPost),
      mediaVariants: ((variants ?? []) as VariantRow[]).map(mapVariant),
    };
  }

  const bundles = await readAllBundles();
  return bundles.find((b) => b.campaign.id === id) ?? null;
}

export async function saveCampaignBundle(
  bundle: CampaignBundle
): Promise<CampaignBundle> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const c = bundle.campaign;
    const baseCampaignRow: Record<string, unknown> = {
      id: c.id,
      title: c.title,
      raw_brief_jp: c.rawBriefJp,
      campaign_goal: c.campaignGoal ?? null,
      target_url: c.targetUrl ?? null,
      post_type: c.postType,
      output_language: c.outputLanguage ?? "auto",
      status: c.status,
      created_by: c.createdBy ?? null,
    };
    let { error: cErr } = await sb.from("campaigns").upsert({
      ...baseCampaignRow,
      platform_angles: c.platformAngles ?? {},
    });
    if (cErr && (cErr.code === "PGRST204" || cErr.code === "42703")) {
      ({ error: cErr } = await sb.from("campaigns").upsert(baseCampaignRow));
    }
    if (cErr) throw new Error(`Supabase saveCampaign: ${cErr.message}`);

    if (bundle.mediaAssets.length > 0) {
      const { error: aErr } = await sb.from("media_assets").upsert(
        bundle.mediaAssets.map((a) => ({
          id: a.id,
          campaign_id: a.campaignId,
          r2_key: a.r2Key,
          mime_type: a.mimeType,
          media_type:
            a.mediaType ?? (a.mimeType.startsWith("video/") ? "video" : "image"),
          width: a.width,
          height: a.height,
          sort_order: a.sortOrder,
          ai_focal_x: a.aiFocalX,
          ai_focal_y: a.aiFocalY,
          ai_description_jp: a.aiDescriptionJp ?? null,
        }))
      );
      if (aErr) throw new Error(`Supabase saveAssets: ${aErr.message}`);
    }

    if (bundle.platformPosts.length > 0) {
      const basePostRows = bundle.platformPosts.map((p) => ({
        id: p.id,
        campaign_id: p.campaignId,
        platform: p.platform,
        enabled: p.enabled,
        generated_caption_jp: p.generatedCaptionJp,
        edited_caption_jp: p.editedCaptionJp,
        hashtags: p.hashtags,
        scheduled_at: p.scheduledAt ?? null,
        approved_at: p.approvedAt ?? null,
        publish_status: p.publishStatus,
        external_post_id: p.externalPostId ?? null,
        external_post_url: p.externalPostUrl ?? null,
        error_message: p.errorMessage ?? null,
      }));
      let { error: pErr } = await sb.from("platform_posts").upsert(
        basePostRows.map((row, idx) => ({
          ...row,
          approved_by: bundle.platformPosts[idx].approvedBy ?? null,
          review_notes: bundle.platformPosts[idx].reviewNotes ?? null,
        }))
      );
      if (pErr && (pErr.code === "PGRST204" || pErr.code === "42703")) {
        ({ error: pErr } = await sb.from("platform_posts").upsert(basePostRows));
      }
      if (pErr) throw new Error(`Supabase savePosts: ${pErr.message}`);
    }

    if (bundle.mediaVariants.length > 0) {
      const { error: vErr } = await sb.from("platform_media_variants").upsert(
        bundle.mediaVariants.map((v) => ({
          id: v.id,
          platform_post_id: v.platformPostId,
          media_asset_id: v.mediaAssetId,
          selected: v.selected,
          fit_mode: v.fitMode,
          focal_x: v.focalX,
          focal_y: v.focalY,
          aspect_ratio: v.aspectRatio,
          processed_r2_key: v.processedR2Key ?? null,
          sort_order: v.sortOrder,
        }))
      );
      if (vErr) throw new Error(`Supabase saveVariants: ${vErr.message}`);
    }

    return bundle;
  }

  const bundles = await readAllBundles();
  const idx = bundles.findIndex((b) => b.campaign.id === bundle.campaign.id);
  if (idx >= 0) {
    bundles[idx] = bundle;
  } else {
    bundles.push(bundle);
  }
  await writeAllBundles(bundles);
  return bundle;
}

export async function updatePlatformPost(
  campaignId: string,
  platform: Platform,
  patch: Partial<PlatformPost>
): Promise<{ post: PlatformPost; campaignStatus: CampaignStatus } | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const updateRow: Record<string, unknown> = {};
    if (patch.enabled !== undefined) updateRow.enabled = patch.enabled;
    if (patch.generatedCaptionJp !== undefined) {
      updateRow.generated_caption_jp = patch.generatedCaptionJp;
    }
    if (patch.editedCaptionJp !== undefined) {
      updateRow.edited_caption_jp = patch.editedCaptionJp;
    }
    if (patch.hashtags !== undefined) updateRow.hashtags = patch.hashtags;
    if (patch.scheduledAt !== undefined) updateRow.scheduled_at = patch.scheduledAt;
    if (patch.approvedAt !== undefined) updateRow.approved_at = patch.approvedAt;
    if (patch.approvedBy !== undefined) updateRow.approved_by = patch.approvedBy;
    if (patch.reviewNotes !== undefined) updateRow.review_notes = patch.reviewNotes;
    if (patch.publishStatus !== undefined) {
      updateRow.publish_status = patch.publishStatus;
    }
    if (patch.externalPostId !== undefined) {
      updateRow.external_post_id = patch.externalPostId;
    }
    if (patch.externalPostUrl !== undefined) {
      updateRow.external_post_url = patch.externalPostUrl;
    }
    if (patch.errorMessage !== undefined) updateRow.error_message = patch.errorMessage;

    let { data: updatedRow, error } = await sb
      .from("platform_posts")
      .update(updateRow)
      .eq("campaign_id", campaignId)
      .eq("platform", platform)
      .select("*")
      .single();

    if (error && (error.code === "PGRST204" || error.code === "42703")) {
      const fallbackRow = { ...updateRow };
      delete fallbackRow.approved_by;
      delete fallbackRow.review_notes;
      if (Object.keys(fallbackRow).length > 0) {
        ({ data: updatedRow, error } = await sb
          .from("platform_posts")
          .update(fallbackRow)
          .eq("campaign_id", campaignId)
          .eq("platform", platform)
          .select("*")
          .single());
      } else {
        ({ data: updatedRow, error } = await sb
          .from("platform_posts")
          .select("*")
          .eq("campaign_id", campaignId)
          .eq("platform", platform)
          .single());
      }
    }

    if (error || !updatedRow) return null;

    const { data: allPosts } = await sb
      .from("platform_posts")
      .select("*")
      .eq("campaign_id", campaignId);

    const mappedPosts = ((allPosts ?? []) as PlatformPostRow[]).map(mapPost);
    const campaignStatus = recomputeCampaignStatus(mappedPosts);
    await sb
      .from("campaigns")
      .update({ status: campaignStatus })
      .eq("id", campaignId);

    return { post: mapPost(updatedRow as PlatformPostRow), campaignStatus };
  }

  const bundles = await readAllBundles();
  const bundleIdx = bundles.findIndex((b) => b.campaign.id === campaignId);
  if (bundleIdx < 0) return null;

  const bundle = bundles[bundleIdx];
  const postIdx = bundle.platformPosts.findIndex((p) => p.platform === platform);
  if (postIdx < 0) return null;

  const now = new Date().toISOString();
  const updatedPost: PlatformPost = {
    ...bundle.platformPosts[postIdx],
    ...patch,
    updatedAt: now,
  };

  bundle.platformPosts[postIdx] = updatedPost;
  const campaignStatus = recomputeCampaignStatus(bundle.platformPosts);
  bundle.campaign = {
    ...bundle.campaign,
    status: campaignStatus,
    updatedAt: now,
  };

  bundles[bundleIdx] = bundle;
  await writeAllBundles(bundles);
  return { post: updatedPost, campaignStatus };
}

export async function updateMediaVariant(
  campaignId: string,
  variantId: string,
  patch: Partial<PlatformMediaVariant>
): Promise<PlatformMediaVariant | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const updateRow: Record<string, unknown> = {};
    if (patch.selected !== undefined) updateRow.selected = patch.selected;
    if (patch.fitMode !== undefined) updateRow.fit_mode = patch.fitMode;
    if (patch.focalX !== undefined) updateRow.focal_x = patch.focalX;
    if (patch.focalY !== undefined) updateRow.focal_y = patch.focalY;
    if (patch.aspectRatio !== undefined) updateRow.aspect_ratio = patch.aspectRatio;
    if (patch.processedR2Key !== undefined) {
      updateRow.processed_r2_key = patch.processedR2Key;
    }

    const { data, error } = await sb
      .from("platform_media_variants")
      .update(updateRow)
      .eq("id", variantId)
      .select("*")
      .single();

    if (error || !data) return null;
    return mapVariant(data as VariantRow);
  }

  const bundles = await readAllBundles();
  const bundleIdx = bundles.findIndex((b) => b.campaign.id === campaignId);
  if (bundleIdx < 0) return null;

  const bundle = bundles[bundleIdx];
  const variantIdx = bundle.mediaVariants.findIndex((v) => v.id === variantId);
  if (variantIdx < 0) return null;

  const now = new Date().toISOString();
  const updatedVariant: PlatformMediaVariant = {
    ...bundle.mediaVariants[variantIdx],
    ...patch,
    updatedAt: now,
  };

  bundle.mediaVariants[variantIdx] = updatedVariant;
  bundle.campaign = {
    ...bundle.campaign,
    updatedAt: now,
  };

  bundles[bundleIdx] = bundle;
  await writeAllBundles(bundles);
  return updatedVariant;
}

export async function deleteCampaignById(id: string): Promise<boolean> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { error } = await sb.from("campaigns").delete().eq("id", id);
    return !error;
  }

  const bundles = await readAllBundles();
  const next = bundles.filter((b) => b.campaign.id !== id);
  if (next.length === bundles.length) return false;
  await writeAllBundles(next);
  return true;
}

export async function updateCampaignBrief(
  id: string,
  patch: {
    title?: string;
    rawBriefJp?: string;
    campaignGoal?: string | null;
    targetUrl?: string | null;
    outputLanguage?: OutputLanguage;
    platformAngles?: Partial<Record<Platform, string>>;
  }
): Promise<CampaignBundle | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const updateRow: Record<string, unknown> = {};
    if (patch.title !== undefined) updateRow.title = patch.title;
    if (patch.rawBriefJp !== undefined) updateRow.raw_brief_jp = patch.rawBriefJp;
    if (patch.campaignGoal !== undefined) {
      updateRow.campaign_goal = patch.campaignGoal;
    }
    if (patch.targetUrl !== undefined) updateRow.target_url = patch.targetUrl;
    if (patch.outputLanguage !== undefined) {
      updateRow.output_language = patch.outputLanguage;
    }
    if (patch.platformAngles !== undefined) {
      updateRow.platform_angles = patch.platformAngles;
    }

    let { error } = await sb.from("campaigns").update(updateRow).eq("id", id);
    if (error && (error.code === "PGRST204" || error.code === "42703")) {
      const fallbackRow = { ...updateRow };
      delete fallbackRow.platform_angles;
      if (Object.keys(fallbackRow).length > 0) {
        ({ error } = await sb.from("campaigns").update(fallbackRow).eq("id", id));
      } else {
        error = null;
      }
    }
    if (error) return null;
    return getCampaignById(id);
  }

  const bundles = await readAllBundles();
  const idx = bundles.findIndex((b) => b.campaign.id === id);
  if (idx < 0) return null;

  const now = new Date().toISOString();
  const existing = bundles[idx];
  const updated: CampaignBundle = {
    ...existing,
    campaign: {
      ...existing.campaign,
      title: patch.title !== undefined ? patch.title : existing.campaign.title,
      rawBriefJp:
        patch.rawBriefJp !== undefined
          ? patch.rawBriefJp
          : existing.campaign.rawBriefJp,
      campaignGoal:
        patch.campaignGoal !== undefined
          ? patch.campaignGoal
          : existing.campaign.campaignGoal,
      targetUrl:
        patch.targetUrl !== undefined
          ? patch.targetUrl
          : existing.campaign.targetUrl,
      outputLanguage:
        patch.outputLanguage !== undefined
          ? patch.outputLanguage
          : existing.campaign.outputLanguage,
      platformAngles:
        patch.platformAngles !== undefined
          ? patch.platformAngles
          : existing.campaign.platformAngles,
      updatedAt: now,
    },
  };

  bundles[idx] = updated;
  await writeAllBundles(bundles);
  return updated;
}

export async function duplicateCampaignById(
  id: string
): Promise<CampaignBundle | null> {
  const source = await getCampaignById(id);
  if (!source) return null;

  const now = new Date().toISOString();
  const newCampaignId = randomUUID();

  const assetIdMap = new Map<string, string>();
  const newAssets: MediaAsset[] = source.mediaAssets.map((asset) => {
    const newId = randomUUID();
    assetIdMap.set(asset.id, newId);
    return {
      ...asset,
      id: newId,
      campaignId: newCampaignId,
      createdAt: now,
    };
  });

  const postIdMap = new Map<string, string>();
  const newPosts: PlatformPost[] = source.platformPosts.map((post) => {
    const newId = randomUUID();
    postIdMap.set(post.id, newId);
    return {
      ...post,
      id: newId,
      campaignId: newCampaignId,
      publishStatus: "pending",
      scheduledAt: null,
      approvedAt: null,
      externalPostId: null,
      externalPostUrl: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    };
  });

  const newVariants: PlatformMediaVariant[] = source.mediaVariants.map(
    (variant) => ({
      ...variant,
      id: randomUUID(),
      platformPostId: postIdMap.get(variant.platformPostId) ?? variant.platformPostId,
      mediaAssetId: assetIdMap.get(variant.mediaAssetId) ?? variant.mediaAssetId,
      createdAt: now,
      updatedAt: now,
    })
  );

  const cloned: CampaignBundle = {
    campaign: {
      ...source.campaign,
      id: newCampaignId,
      title: `${source.campaign.title} (Copy)`,
      status: "in_review",
      createdAt: now,
      updatedAt: now,
    },
    mediaAssets: newAssets,
    platformPosts: newPosts,
    mediaVariants: newVariants,
  };

  return saveCampaignBundle(cloned);
}

export async function appendCampaignMedia(
  campaignId: string,
  newAssets: MediaAsset[],
  newVariants: PlatformMediaVariant[]
): Promise<CampaignBundle | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    if (newAssets.length > 0) {
      const { error: aErr } = await sb.from("media_assets").upsert(
        newAssets.map((a) => ({
          id: a.id,
          campaign_id: a.campaignId,
          r2_key: a.r2Key,
          mime_type: a.mimeType,
          media_type:
            a.mediaType ?? (a.mimeType.startsWith("video/") ? "video" : "image"),
          width: a.width,
          height: a.height,
          sort_order: a.sortOrder,
          ai_focal_x: a.aiFocalX,
          ai_focal_y: a.aiFocalY,
          ai_description_jp: a.aiDescriptionJp ?? null,
        }))
      );
      if (aErr) throw new Error(`Supabase appendAssets: ${aErr.message}`);
    }

    if (newVariants.length > 0) {
      const { error: vErr } = await sb.from("platform_media_variants").upsert(
        newVariants.map((v) => ({
          id: v.id,
          platform_post_id: v.platformPostId,
          media_asset_id: v.mediaAssetId,
          selected: v.selected,
          fit_mode: v.fitMode,
          focal_x: v.focalX,
          focal_y: v.focalY,
          aspect_ratio: v.aspectRatio,
          processed_r2_key: v.processedR2Key ?? null,
          sort_order: v.sortOrder,
        }))
      );
      if (vErr) throw new Error(`Supabase appendVariants: ${vErr.message}`);
    }

    const { count } = await sb
      .from("media_assets")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId);

    if ((count ?? 0) > 1) {
      await sb
        .from("campaigns")
        .update({ post_type: "carousel" })
        .eq("id", campaignId);
    }

    return getCampaignById(campaignId);
  }

  const bundles = await readAllBundles();
  const idx = bundles.findIndex((b) => b.campaign.id === campaignId);
  if (idx < 0) return null;

  const existing = bundles[idx];
  const mergedAssets = [...existing.mediaAssets, ...newAssets];
  const updated: CampaignBundle = {
    ...existing,
    campaign: {
      ...existing.campaign,
      postType:
        existing.campaign.postType === "video"
          ? "video"
          : mergedAssets.length > 1
            ? "carousel"
            : "single_image",
      updatedAt: new Date().toISOString(),
    },
    mediaAssets: mergedAssets,
    mediaVariants: [...existing.mediaVariants, ...newVariants],
  };

  bundles[idx] = updated;
  await writeAllBundles(bundles);
  return updated;
}

export async function reorderPlatformVariants(
  campaignId: string,
  platformPostId: string,
  orderedVariantIds: string[]
): Promise<PlatformMediaVariant[] | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    for (let i = 0; i < orderedVariantIds.length; i++) {
      await sb
        .from("platform_media_variants")
        .update({ sort_order: i })
        .eq("id", orderedVariantIds[i])
        .eq("platform_post_id", platformPostId);
    }
    const { data, error } = await sb
      .from("platform_media_variants")
      .select("*")
      .eq("platform_post_id", platformPostId)
      .order("sort_order", { ascending: true });
    if (error || !data) return null;
    return (data as VariantRow[]).map(mapVariant);
  }

  const bundles = await readAllBundles();
  const idx = bundles.findIndex((b) => b.campaign.id === campaignId);
  if (idx < 0) return null;

  const orderMap = new Map<string, number>();
  orderedVariantIds.forEach((vid, i) => orderMap.set(vid, i));
  const now = new Date().toISOString();

  const existing = bundles[idx];
  const nextVariants = existing.mediaVariants.map((v) => {
    if (v.platformPostId !== platformPostId || !orderMap.has(v.id)) return v;
    return {
      ...v,
      sortOrder: orderMap.get(v.id)!,
      updatedAt: now,
    };
  });

  bundles[idx] = {
    ...existing,
    campaign: { ...existing.campaign, updatedAt: now },
    mediaVariants: nextVariants,
  };
  await writeAllBundles(bundles);
  return nextVariants
    .filter((v) => v.platformPostId === platformPostId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function removeCampaignMediaAsset(
  campaignId: string,
  assetId: string
): Promise<CampaignBundle | null> {
  if (isSupabaseAdminConfigured()) {
    const sb = createAdminSupabaseClient();
    const { error } = await sb
      .from("media_assets")
      .delete()
      .eq("id", assetId)
      .eq("campaign_id", campaignId);
    if (error) return null;

    const { count } = await sb
      .from("media_assets")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId);

    if ((count ?? 0) === 1) {
      await sb
        .from("campaigns")
        .update({ post_type: "single_image" })
        .eq("id", campaignId);
    }

    return getCampaignById(campaignId);
  }

  const bundles = await readAllBundles();
  const idx = bundles.findIndex((b) => b.campaign.id === campaignId);
  if (idx < 0) return null;

  const existing = bundles[idx];
  const nextAssets = existing.mediaAssets.filter((a) => a.id !== assetId);
  if (nextAssets.length === existing.mediaAssets.length) return null;
  const nextVariants = existing.mediaVariants.filter(
    (v) => v.mediaAssetId !== assetId
  );

  const updated: CampaignBundle = {
    ...existing,
    campaign: {
      ...existing.campaign,
      postType:
        existing.campaign.postType === "video"
          ? "video"
          : nextAssets.length > 1
            ? "carousel"
            : "single_image",
      updatedAt: new Date().toISOString(),
    },
    mediaAssets: nextAssets,
    mediaVariants: nextVariants,
  };
  bundles[idx] = updated;
  await writeAllBundles(bundles);
  return updated;
}
