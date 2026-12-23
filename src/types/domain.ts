import { z } from "zod";

export const PLATFORMS = ["linkedin", "x", "facebook", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const FIT_MODES = ["smart_crop", "blur_pad", "solid_pad"] as const;
export type FitMode = (typeof FIT_MODES)[number];

export const CAMPAIGN_STATUSES = [
  "draft",
  "generating",
  "in_review",
  "scheduled",
  "publishing",
  "published",
  "partial_failed",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const PUBLISH_STATUSES = [
  "pending",
  "approved",
  "scheduled",
  "publishing",
  "published",
  "failed",
] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];

export const OUTPUT_LANGUAGES = ["auto", "ja", "th", "en"] as const;
export type OutputLanguage = (typeof OUTPUT_LANGUAGES)[number];

export interface PlatformSpec {
  id: Platform;
  label: string;
  shortLabel: string;
  defaultAspectRatio: string;
  recommendedSize: string;
  alternateRatios: string[];
  videoDefaultAspectRatio: string;
  videoAlternateRatios: string[];
  maxImages: number;
  maxWeightedChars: number;
  approxJpChars: number;
  supportsClickableCaptionUrl: boolean;
  toneSummaryJp: string;
}

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    shortLabel: "LI",
    defaultAspectRatio: "4:5",
    recommendedSize: "1080 × 1350",
    alternateRatios: ["1:1", "1.91:1"],
    videoDefaultAspectRatio: "1:1",
    videoAlternateRatios: ["16:9", "9:16"],
    maxImages: 9,
    maxWeightedChars: 3000,
    approxJpChars: 3000,
    supportsClickableCaptionUrl: true,
    toneSummaryJp: "ビジネス・丁寧語（です・ます）",
  },
  x: {
    id: "x",
    label: "X (Twitter)",
    shortLabel: "X",
    defaultAspectRatio: "16:9",
    recommendedSize: "1200 × 675",
    alternateRatios: ["1:1"],
    videoDefaultAspectRatio: "16:9",
    videoAlternateRatios: ["1:1", "9:16"],
    maxImages: 4,
    maxWeightedChars: 280,
    approxJpChars: 140,
    supportsClickableCaptionUrl: true,
    toneSummaryJp: "簡潔・スマート（全角140字目安）",
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    shortLabel: "FB",
    defaultAspectRatio: "4:5",
    recommendedSize: "1080 × 1350",
    alternateRatios: ["1:1"],
    videoDefaultAspectRatio: "9:16",
    videoAlternateRatios: ["1:1", "16:9"],
    maxImages: 10,
    maxWeightedChars: 63206,
    approxJpChars: 5000,
    supportsClickableCaptionUrl: true,
    toneSummaryJp: "丁寧＋親しみやすい・ストーリー重視",
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    shortLabel: "IG",
    defaultAspectRatio: "4:5",
    recommendedSize: "1080 × 1350",
    alternateRatios: ["1:1"],
    videoDefaultAspectRatio: "9:16",
    videoAlternateRatios: ["1:1", "4:5"],
    maxImages: 10,
    maxWeightedChars: 2200,
    approxJpChars: 2200,
    supportsClickableCaptionUrl: false,
    toneSummaryJp: "世界観重視・ビジュアルファースト",
  },
};

export const platformRuleSchema = z.object({
  label: z.string().min(1),
  politenessLevel: z.string().min(1),
  toneInstructionsJp: z.string().min(1),
  hashtagMin: z.number().int().min(0).max(30),
  hashtagMax: z.number().int().min(0).max(30),
  defaultHashtags: z.array(z.string()),
  ctaRuleJp: z.string(),
  examplePosts: z.array(z.string()),
});

export type PlatformRule = z.infer<typeof platformRuleSchema>;

export const brandColorsSchema = z.object({
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/, "6桁のHEXカラーを入力してください"),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/, "6桁のHEXカラーを入力してください"),
});

export type BrandColors = z.infer<typeof brandColorsSchema>;

export const brandGuidelinesSchema = z.object({
  id: z.string().optional(),
  brandName: z.string().min(1, "ブランド名は必須です"),
  brandDescriptionJp: z.string().min(1, "ブランド説明は必須です"),
  coreToneRulesJp: z.string().min(1, "コアトーンルールは必須です"),
  ngWords: z.array(z.string()),
  brandColors: brandColorsSchema,
  platformRules: z.object({
    linkedin: platformRuleSchema,
    x: platformRuleSchema,
    facebook: platformRuleSchema,
    instagram: platformRuleSchema,
  }),
  updatedAt: z.string().optional(),
});

export type BrandGuidelines = z.infer<typeof brandGuidelinesSchema>;

export interface Campaign {
  id: string;
  title: string;
  rawBriefJp: string;
  campaignGoal?: string | null;
  targetUrl?: string | null;
  postType: "single_image" | "carousel" | "video";
  outputLanguage?: OutputLanguage;
  platformAngles?: Partial<Record<Platform, string>>;
  status: CampaignStatus;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAsset {
  id: string;
  campaignId: string;
  r2Key: string;
  mimeType: string;
  mediaType?: "image" | "video";
  width: number;
  height: number;
  sortOrder: number;
  aiFocalX: number;
  aiFocalY: number;
  aiDescriptionJp?: string | null;
  createdAt: string;
}

export interface PlatformPost {
  id: string;
  campaignId: string;
  platform: Platform;
  enabled: boolean;
  generatedCaptionJp: string;
  editedCaptionJp: string;
  hashtags: string[];
  scheduledAt?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  reviewNotes?: string | null;
  publishStatus: PublishStatus;
  externalPostId?: string | null;
  externalPostUrl?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformMediaVariant {
  id: string;
  platformPostId: string;
  mediaAssetId: string;
  selected: boolean;
  fitMode: FitMode;
  focalX: number;
  focalY: number;
  aspectRatio: string;
  processedR2Key?: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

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
