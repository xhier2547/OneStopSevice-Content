import type { Platform } from "@/types/domain";

export function slugifyCampaign(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

  return slug || "campaign";
}

export function buildUtmUrl(
  baseUrl: string,
  params: { platform: Platform; campaignTitle: string; medium?: string }
): string {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set("utm_source", params.platform);
    url.searchParams.set("utm_medium", params.medium ?? "social");
    url.searchParams.set("utm_campaign", slugifyCampaign(params.campaignTitle));
    return url.toString();
  } catch {
    return baseUrl;
  }
}
