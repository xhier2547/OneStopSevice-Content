import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  Campaign,
  CampaignStatus,
  MediaAsset,
  Platform,
  PlatformMediaVariant,
  PlatformPost,
} from "@/types/domain";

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

export async function listCampaigns(): Promise<CampaignBundle[]> {
  const bundles = await readAllBundles();
  return bundles.sort(
    (a, b) =>
      new Date(b.campaign.createdAt).getTime() -
      new Date(a.campaign.createdAt).getTime()
  );
}

export async function getCampaignById(
  id: string
): Promise<CampaignBundle | null> {
  const bundles = await readAllBundles();
  return bundles.find((b) => b.campaign.id === id) ?? null;
}

export async function saveCampaignBundle(
  bundle: CampaignBundle
): Promise<CampaignBundle> {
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
  const bundles = await readAllBundles();
  const next = bundles.filter((b) => b.campaign.id !== id);
  if (next.length === bundles.length) return false;
  await writeAllBundles(next);
  return true;
}
