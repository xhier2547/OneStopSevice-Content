"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  CalendarClock,
  RefreshCw,
  Save,
  Crosshair,
  Loader2,
  X,
  Plus,
  LayoutGrid,
  SlidersHorizontal,
  Eye,
  Send,
  RotateCcw,
  FileText,
  Sparkles,
  BookOpenCheck,
  GitCompare,
  MessageSquareText,
  ShieldAlert,
  ImagePlus,
  Trash2,
  Crop,
  Download,
  GripVertical,
  Copy,
  Check,
  ChevronDown,
} from "lucide-react";
const VisualImageCropper = dynamic(
  () =>
    import("@/components/campaigns/visual-image-cropper").then(
      (mod) => mod.VisualImageCropper
    ),
  { ssr: false }
);
import type { CropRect } from "@/lib/media-processor";
import {
  SocialFeedMockup,
  type PreviewReadingMode,
} from "@/components/campaigns/social-feed-mockup";
import {
  OUTPUT_LANGUAGES,
  PLATFORMS,
  PLATFORM_SPECS,
  type Campaign,
  type CampaignStatus,
  type FitMode,
  type MediaAsset,
  type OutputLanguage,
  type Platform,
  type PlatformMediaVariant,
  type PlatformPost,
} from "@/types/domain";
import { DEFAULT_BRAND_GUIDELINES } from "@/lib/brand-defaults";
import { countXWeightedChars, findNgWords, X_MAX_WEIGHT } from "@/lib/x-text";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";
import { CAMPAIGN_TEMPLATES } from "@/lib/campaign-templates";
import type {
  HookVariant,
  HookVariantsResult,
  ToneCheckResult,
} from "@/lib/ai/claude";
import {
  FOLD_LINE_LIMITS,
  JST_PEAK_SLOTS,
  getNextJstPeakSlotLocalInput,
} from "@/lib/japanese-marketing";
import { scanCaptionForLeaks } from "@/lib/security-scanner";
import type { SafeSocialConnection } from "@/lib/publish-store";

export interface MediaAssetWithUrl extends MediaAsset {
  url: string;
}

export interface MediaVariantWithUrl extends PlatformMediaVariant {
  url: string | null;
}

export interface ReviewStudioInitialData {
  campaign: Campaign;
  mediaAssets: MediaAssetWithUrl[];
  platformPosts: PlatformPost[];
  mediaVariants: MediaVariantWithUrl[];
}

const FIT_MODES: {
  value: FitMode;
  label: string;
  descJa: string;
  descEn: string;
}[] = [
  {
    value: "smart_crop",
    label: "Smart Crop",
    descJa: "主役・顔を中心に比率へ切り抜き（余白なし）",
    descEn: "Crop around your subject to fill the frame (no borders)",
  },
  {
    value: "blur_pad",
    label: "Blur Pad",
    descJa: "元画像を切らずに背景をぼかして自然に埋める",
    descEn: "Keep full image with a soft blurred background behind it",
  },
  {
    value: "solid_pad",
    label: "Solid Pad",
    descJa: "元画像を切らずに単色フレーム・余白で整える",
    descEn: "Keep full image inside a clean solid-color frame",
  },
];

const FOCAL_ANCHOR_PRESETS = [
  { id: "center", labelJa: "中央", labelEn: "Center", x: 0.5, y: 0.5 },
  { id: "top", labelJa: "上 / 顔", labelEn: "Top / Face", x: 0.5, y: 0.2 },
  { id: "left", labelJa: "左", labelEn: "Left", x: 0.2, y: 0.5 },
  { id: "right", labelJa: "右", labelEn: "Right", x: 0.8, y: 0.5 },
] as const;

const BLUR_STRENGTH_PRESETS = [
  { labelJa: "弱", labelEn: "Soft", value: 14 },
  { labelJa: "標準", labelEn: "Medium", value: 28 },
  { labelJa: "強", labelEn: "Strong", value: 44 },
] as const;

const BLUR_BRIGHTNESS_PRESETS = [
  { labelJa: "暗め", labelEn: "Dark", value: 0.55 },
  { labelJa: "標準", labelEn: "Balanced", value: 0.78 },
  { labelJa: "明るめ", labelEn: "Bright", value: 1.0 },
] as const;

const SOLID_BG_SWATCHES = [
  { label: "Light Gray", hex: "#f4f4f5" },
  { label: "Pure White", hex: "#ffffff" },
  { label: "Charcoal", hex: "#18181b" },
  { label: "Warm Cream", hex: "#faf5ef" },
  { label: "Soft Blue", hex: "#eef4ff" },
] as const;

const FRAME_MARGIN_PRESETS = [0, 4, 8, 14] as const;

export function ReviewStudio({
  initialData,
  initialPlatform,
  connections = [],
  initialNdaTerms,
}: {
  initialData: ReviewStudioInitialData;
  initialPlatform?: Platform;
  connections?: SafeSocialConnection[];
  initialNdaTerms?: string[];
}) {
  const { t, locale } = useLanguage();
  const [campaignStatus, setCampaignStatus] = useState<CampaignStatus>(
    initialData.campaign.status
  );
  const [posts, setPosts] = useState<PlatformPost[]>(initialData.platformPosts);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetWithUrl[]>(
    initialData.mediaAssets
  );
  const [variants, setVariants] = useState<MediaVariantWithUrl[]>(
    initialData.mediaVariants
  );
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [draggedVariantId, setDraggedVariantId] = useState<string | null>(null);
  const [dragOverVariantId, setDragOverVariantId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [blurSigma, setBlurSigma] = useState<number>(28);
  const [blurBrightness, setBlurBrightness] = useState<number>(0.78);
  const [brandBgHex, setBrandBgHex] = useState<string>(
    DEFAULT_BRAND_GUIDELINES.brandColors.background
  );
  const [padPercent, setPadPercent] = useState<number>(8);
  const addMediaInputRef = useRef<HTMLInputElement>(null);
  const [campaignTitle, setCampaignTitle] = useState(initialData.campaign.title);
  const [briefTitle, setBriefTitle] = useState(initialData.campaign.title);
  const [briefRaw, setBriefRaw] = useState(initialData.campaign.rawBriefJp);
  const [briefGoal, setBriefGoal] = useState(
    initialData.campaign.campaignGoal ?? ""
  );
  const [briefUrl, setBriefUrl] = useState(
    initialData.campaign.targetUrl ?? ""
  );
  const [briefLang, setBriefLang] = useState<OutputLanguage>(
    initialData.campaign.outputLanguage ?? "auto"
  );
  const [briefAngles, setBriefAngles] = useState<Record<Platform, string>>({
    linkedin: initialData.campaign.platformAngles?.linkedin ?? "",
    x: initialData.campaign.platformAngles?.x ?? "",
    facebook: initialData.campaign.platformAngles?.facebook ?? "",
    instagram: initialData.campaign.platformAngles?.instagram ?? "",
  });
  const [savingBrief, setSavingBrief] = useState(false);
  const [showAiDiff, setShowAiDiff] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [checkingTone, setCheckingTone] = useState(false);
  const [toneResult, setToneResult] = useState<ToneCheckResult | null>(null);
  const [generatingHooks, setGeneratingHooks] = useState(false);
  const [hookVariants, setHookVariants] = useState<HookVariant[]>([]);
  const [ndaTerms, setNdaTerms] = useState<string[]>(initialNdaTerms ?? []);

  useEffect(() => {
    if (initialNdaTerms !== undefined) return;
    let active = true;
    async function loadNdaTerms() {
      try {
        const res = await fetch("/api/knowledge", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = await res.json();
        if (!active) return;
        setNdaTerms(Array.isArray(json.ndaTerms) ? json.ndaTerms : []);
      } catch {
        // Keep empty NDA terms if endpoint fails
      }
    }
    loadNdaTerms();
    return () => {
      active = false;
    };
  }, [initialNdaTerms]);

  const [activePlatform, setActivePlatform] = useState<Platform>(
    initialPlatform ?? "linkedin"
  );
  const [viewMode, setViewMode] = useState<"brief" | "edit" | "side_by_side">(
    "edit"
  );
  const [leftTab, setLeftTab] = useState<"media" | "preview">("media");
  const [previewReadingMode, setPreviewReadingMode] =
    useState<PreviewReadingMode>("collapsed");
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);

  const [savingPost, setSavingPost] = useState(false);
  const [savingExample, setSavingExample] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishingAll, setPublishingAll] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [rerenderingVariantId, setRerenderingVariantId] = useState<
    string | null
  >(null);
  const [instruction, setInstruction] = useState("");
  const [newTag, setNewTag] = useState("");
  const [scheduleInput, setScheduleInput] = useState("");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [copiedPost, setCopiedPost] = useState(false);
  const [savedSnapshots, setSavedSnapshots] = useState<
    Record<Platform, { caption: string; hashtags: string }>
  >(() => {
    const init = {} as Record<Platform, { caption: string; hashtags: string }>;
    for (const p of initialData.platformPosts) {
      init[p.platform] = {
        caption: p.editedCaptionJp,
        hashtags: p.hashtags.join("\u0000"),
      };
    }
    return init;
  });

  useEffect(() => {
    if (!notice || notice.type !== "success") return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  function isPostDirty(post: PlatformPost): boolean {
    const snap = savedSnapshots[post.platform];
    if (!snap) return false;
    return (
      post.editedCaptionJp !== snap.caption ||
      post.hashtags.join("\u0000") !== snap.hashtags
    );
  }

  async function handleCopyPost() {
    const parts = [
      currentPost.editedCaptionJp.trim(),
      currentPost.hashtags.join(" ").trim(),
    ].filter(Boolean);
    const fullText = parts.join("\n\n");
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedPost(true);
      setNotice({
        type: "success",
        text: t(
          `${spec.label} の本文とハッシュタグをコピーしました。`,
          `Copied ${spec.label} caption & hashtags.`
        ),
      });
      setTimeout(() => setCopiedPost(false), 2000);
    } catch {
      setNotice({
        type: "error",
        text: t("コピーに失敗しました。", "Failed to copy post to clipboard."),
      });
    }
  }

  const currentPost = posts.find((p) => p.platform === activePlatform)!;
  const spec = PLATFORM_SPECS[activePlatform];
  const activeConn = connections.find((c) => c.platform === activePlatform);
  const isRealLiveConnected =
    activeConn?.status === "connected" &&
    activeConn.accountType !== "sandbox" &&
    activeConn.hasToken;

  const platformVariants = useMemo(
    () =>
      variants
        .filter((v) => v.platformPostId === currentPost.id)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [variants, currentPost.id]
  );

  const safeIdx = Math.min(activeVariantIdx, Math.max(0, platformVariants.length - 1));
  const activeVariant = platformVariants[safeIdx];
  const activeAsset = activeVariant
    ? mediaAssets.find((a) => a.id === activeVariant.mediaAssetId)
    : undefined;

  const selectedCount = platformVariants.filter((v) => v.selected).length;
  const isOverMaxImages = selectedCount > spec.maxImages;

  const fullTextForCheck = `${currentPost.editedCaptionJp} ${currentPost.hashtags.join(" ")}`;
  const xWeight = useMemo(
    () => countXWeightedChars(currentPost.editedCaptionJp),
    [currentPost.editedCaptionJp]
  );
  const matchedNgWords = useMemo(
    () => findNgWords(fullTextForCheck, DEFAULT_BRAND_GUIDELINES.ngWords),
    [fullTextForCheck]
  );
  const securityFindings = useMemo(
    () => scanCaptionForLeaks(fullTextForCheck, ndaTerms),
    [fullTextForCheck, ndaTerms]
  );
  const hasBlockingSecurityIssue = securityFindings.some(
    (f) => f.type === "nda_term" || f.type === "internal_url"
  );
  const foldLineLimit = FOLD_LINE_LIMITS[activePlatform];
  const openingCharCount = useMemo(() => {
    const trimmed = currentPost.editedCaptionJp.trim();
    if (!trimmed) return 0;
    const firstBlock = trimmed.split(/\r?\n\s*\r?\n/)[0] ?? trimmed;
    return firstBlock.trim().length;
  }, [currentPost.editedCaptionJp]);

  const isVideoCampaign = initialData.campaign.postType === "video";
  const allowedRatios = useMemo(
    () =>
      isVideoCampaign
        ? [spec.videoDefaultAspectRatio, ...spec.videoAlternateRatios]
        : Array.from(
            new Set([
              spec.defaultAspectRatio,
              ...spec.alternateRatios,
              "4:3",
              "3:2",
              "9:16",
            ])
          ),
    [spec, isVideoCampaign]
  );

  async function handleAddImages(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    );
    if (files.length === 0) return;

    setUploadingMedia(true);
    setNotice(null);
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      const res = await fetch(`/api/campaigns/${initialData.campaign.id}/media`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("画像の追加に失敗しました。", "Failed to upload additional images."),
        });
        return;
      }
      setMediaAssets(json.data.mediaAssets ?? []);
      setVariants(json.data.mediaVariants ?? []);
      setNotice({
        type: "success",
        text: t(
          `${files.length}枚の画像を追加しました。`,
          `Added ${files.length} image${files.length === 1 ? "" : "s"}.`
        ),
      });
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setUploadingMedia(false);
      if (addMediaInputRef.current) addMediaInputRef.current.value = "";
    }
  }

  async function handleReorderByIds(fromId: string, toId: string) {
    if (fromId === toId) return;
    const fromIdx = platformVariants.findIndex((v) => v.id === fromId);
    const toIdx = platformVariants.findIndex((v) => v.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;

    const currentActiveId = activeVariant?.id;
    const reordered = [...platformVariants];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    const orderedIds = reordered.map((v) => v.id);

    const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
    setVariants((prev) =>
      prev.map((v) =>
        v.platformPostId === currentPost.id && orderMap.has(v.id)
          ? { ...v, sortOrder: orderMap.get(v.id)! }
          : v
      )
    );
    if (currentActiveId) {
      const nextActiveIdx = orderedIds.indexOf(currentActiveId);
      if (nextActiveIdx >= 0) setActiveVariantIdx(nextActiveIdx);
    }

    try {
      const res = await fetch(`/api/campaigns/${initialData.campaign.id}/media`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformPostId: currentPost.id,
          orderedVariantIds: orderedIds,
        }),
      });
      if (!res.ok) {
        setNotice({
          type: "error",
          text: t("並び替えの保存に失敗しました。", "Failed to save image order."),
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    }
  }

  async function handleReorderVariant(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= platformVariants.length) return;
    const fromId = platformVariants[index]?.id;
    const toId = platformVariants[targetIdx]?.id;
    if (!fromId || !toId) return;
    await handleReorderByIds(fromId, toId);
    setActiveVariantIdx(targetIdx);
  }

  async function handleDeleteAsset(assetId: string) {
    if (mediaAssets.length <= 1) return;
    setUploadingMedia(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/media?assetId=${encodeURIComponent(assetId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.data) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("画像の削除に失敗しました。", "Failed to delete image."),
        });
        return;
      }
      setMediaAssets(json.data.mediaAssets ?? []);
      setVariants(json.data.mediaVariants ?? []);
      setActiveVariantIdx(0);
      setNotice({
        type: "success",
        text: t("画像を削除しました。", "Image removed."),
      });
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setUploadingMedia(false);
    }
  }

  function updateLocalPost(patch: Partial<PlatformPost>) {
    setPosts((prev) =>
      prev.map((p) => (p.platform === activePlatform ? { ...p, ...patch } : p))
    );
  }

  async function handleSaveBrief(regenerateAll: boolean) {
    if (!briefTitle.trim() || !briefRaw.trim()) {
      setNotice({
        type: "error",
        text: t(
          "タイトルとブリーフを入力してください。",
          "Please enter a title and content brief."
        ),
      });
      return;
    }

    setSavingBrief(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/campaigns/${initialData.campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: briefTitle.trim(),
          rawBriefJp: briefRaw.trim(),
          campaignGoal: briefGoal.trim() || null,
          targetUrl: briefUrl.trim() || null,
          outputLanguage: briefLang,
          platformAngles: Object.fromEntries(
            Object.entries(briefAngles).map(([k, v]) => [k, v.trim()])
          ),
          regenerateAll,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error ?? t("保存に失敗しました。", "Failed to save brief."),
        });
        return;
      }

      setCampaignTitle(json.data.campaign.title);
      setPosts(json.data.platformPosts);
      setCampaignStatus(json.data.campaign.status);
      if (regenerateAll) {
        const nextSnaps = {} as Record<
          Platform,
          { caption: string; hashtags: string }
        >;
        for (const p of json.data.platformPosts as PlatformPost[]) {
          nextSnaps[p.platform] = {
            caption: p.editedCaptionJp,
            hashtags: p.hashtags.join("\u0000"),
          };
        }
        setSavedSnapshots(nextSnaps);
      }

      if (regenerateAll) {
        const sourceLabel =
          json.aiSource === "claude"
            ? "Claude"
            : json.aiSource === "gemini"
              ? "Gemini"
              : "Fallback";
        setNotice({
          type: "success",
          text: t(
            `ブリーフを保存し、全4プラットフォームを再生成しました（${sourceLabel}）。`,
            `Brief saved & all 4 platforms regenerated (${sourceLabel}).`
          ),
        });
        setViewMode("side_by_side");
      } else {
        setNotice({
          type: "success",
          text: t("ブリーフを保存しました。", "Brief saved."),
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setSavingBrief(false);
    }
  }

  async function handleSaveBrandExample() {
    const caption = currentPost.editedCaptionJp.trim();
    if (caption.length < 5) return;
    setSavingExample(true);
    setNotice(null);
    try {
      const res = await fetch("/api/brand-guidelines/examples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: activePlatform,
          caption,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("お手本の保存に失敗しました。", "Failed to save brand example."),
        });
        return;
      }
      setNotice({
        type: "success",
        text: json.added
          ? t(
              `${spec.label} のお手本として Brand Voice に保存しました（計${json.totalExamples}件）。`,
              `Saved as a ${spec.label} Brand Voice example (${json.totalExamples} total).`
            )
          : t(
              "このテキストはすでにお手本に登録されています。",
              "This caption is already saved in Brand Voice examples."
            ),
      });
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setSavingExample(false);
    }
  }

  async function handleCheckTone() {
    const caption = currentPost.editedCaptionJp.trim();
    if (!caption) return;
    setCheckingTone(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}/tone-check`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caption }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.data) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("品質チェックに失敗しました。", "Tone check failed."),
        });
        return;
      }
      setToneResult(json.data as ToneCheckResult);
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setCheckingTone(false);
    }
  }

  async function handleGenerateHooks() {
    const caption = currentPost.editedCaptionJp.trim();
    if (!caption) return;
    setGeneratingHooks(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}/hooks`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caption }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.data) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("フック案の生成に失敗しました。", "Failed to generate hooks."),
        });
        return;
      }
      const data = json.data as HookVariantsResult;
      setHookVariants(Array.isArray(data.hooks) ? data.hooks : []);
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setGeneratingHooks(false);
    }
  }

  function applyHookVariant(hookText: string) {
    const cleanHook = hookText.trim();
    if (!cleanHook) return;
    const current = currentPost.editedCaptionJp;
    const lines = current.split("\n");
    const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;

    let updated: string;
    if (!current.trim()) {
      updated = cleanHook;
    } else if (nonEmptyCount <= 1) {
      updated = `${cleanHook}\n${current}`;
    } else {
      const firstNonEmptyIdx = lines.findIndex((l) => l.trim().length > 0);
      lines[firstNonEmptyIdx] = cleanHook;
      updated = lines.join("\n");
    }

    updateLocalPost({ editedCaptionJp: updated });
    setHookVariants([]);
  }

  async function handleSaveReviewNotes() {
    setSavingNotes(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewNotes: currentPost.reviewNotes?.trim() || null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("レビューメモの保存に失敗しました。", "Failed to save review notes."),
        });
        return;
      }
      setPosts((prev) =>
        prev.map((p) => (p.platform === activePlatform ? json.data : p))
      );
      setNotice({
        type: "success",
        text: t("レビューメモを保存しました。", "Review note saved."),
      });
    } catch {
      setNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error occurred."),
      });
    } finally {
      setSavingNotes(false);
    }
  }

  async function savePost(extraPatch?: Partial<PlatformPost>) {
    setSavingPost(true);
    setNotice(null);

    try {
      const payload = {
        editedCaptionJp: currentPost.editedCaptionJp,
        hashtags: currentPost.hashtags,
        enabled: currentPost.enabled,
        ...extraPatch,
      };

      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error ?? "保存に失敗しました。" });
        return;
      }

      setPosts((prev) =>
        prev.map((p) => (p.platform === activePlatform ? json.data : p))
      );
      setSavedSnapshots((prev) => ({
        ...prev,
        [activePlatform]: {
          caption: (json.data as PlatformPost).editedCaptionJp,
          hashtags: (json.data as PlatformPost).hashtags.join("\u0000"),
        },
      }));
      setCampaignStatus(json.campaignStatus);
      setNotice({
        type: "success",
        text: extraPatch?.publishStatus === "scheduled"
          ? `${spec.label} を予約済み（Dry-Run）に設定しました。`
          : extraPatch?.publishStatus === "approved"
            ? `${spec.label} を承認しました。`
            : `${spec.label} の内容を保存しました。`,
      });
    } catch {
      setNotice({ type: "error", text: "通信エラーが発生しました。" });
    } finally {
      setSavingPost(false);
    }
  }

  async function handlePublishAll() {
    setPublishingAll(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/publish-all`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error ?? "一括公開に失敗しました。",
        });
        return;
      }

      setPosts(json.data);
      setCampaignStatus(json.campaignStatus);
      setNotice({
        type: json.failedCount > 0 ? "error" : "success",
        text: `4SNSまとめて公開完了: 成功 ${json.publishedCount}件 / 失敗 ${json.failedCount}件（Sandbox Feed で確認できます）`,
      });
    } catch {
      setNotice({ type: "error", text: "通信エラーが発生しました。" });
    } finally {
      setPublishingAll(false);
    }
  }

  async function handlePublish(
    simulateFailure = false,
    modeOverride?: "dry_run" | "live"
  ) {
    setPublishing(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ simulateFailure, mode: modeOverride }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error ?? "配信処理に失敗しました。" });
        return;
      }

      setPosts((prev) =>
        prev.map((p) => (p.platform === activePlatform ? json.data : p))
      );
      setSavedSnapshots((prev) => ({
        ...prev,
        [activePlatform]: {
          caption: (json.data as PlatformPost).editedCaptionJp,
          hashtags: (json.data as PlatformPost).hashtags.join("\u0000"),
        },
      }));
      setCampaignStatus(json.campaignStatus);

      if (json.result?.ok) {
        setNotice({
          type: "success",
          text: `${spec.label} を公開しました（${json.result.mode === "live" ? "Live" : "Dry-Run"} / ID: ${json.result.externalPostId}）。`,
        });
      } else {
        setNotice({
          type: "error",
          text: json.result?.errorMessage ?? `${spec.label} の公開に失敗しました。`,
        });
      }
    } catch {
      setNotice({ type: "error", text: "通信エラーが発生しました。" });
    } finally {
      setPublishing(false);
    }
  }

  async function handleRegenerate() {
    setRegenerating(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/posts/${activePlatform}/regenerate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instruction: instruction.trim() || undefined }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error ?? "再生成に失敗しました。" });
        return;
      }
      setPosts((prev) =>
        prev.map((p) => (p.platform === activePlatform ? json.data : p))
      );
      setSavedSnapshots((prev) => ({
        ...prev,
        [activePlatform]: {
          caption: (json.data as PlatformPost).editedCaptionJp,
          hashtags: (json.data as PlatformPost).hashtags.join("\u0000"),
        },
      }));
      setCampaignStatus(json.campaignStatus);
      setInstruction("");
      const sourceLabel =
        json.aiSource === "claude"
          ? "Claude"
          : json.aiSource === "gemini"
            ? "Gemini"
            : "Fallback";
      setNotice({
        type: "success",
        text: `${spec.label} のコピーを再生成しました（${sourceLabel}）。`,
      });
    } catch {
      setNotice({ type: "error", text: "通信エラーが発生しました。" });
    } finally {
      setRegenerating(false);
    }
  }

  async function patchVariant(
    variantId: string,
    patch: {
      fitMode?: FitMode;
      focalX?: number;
      focalY?: number;
      aspectRatio?: string;
      selected?: boolean;
      cropRect?: CropRect;
      rotateDeg?: number;
      flipH?: boolean;
      brandBgHex?: string;
      padPercent?: number;
      blurSigma?: number;
      blurBrightness?: number;
    }
  ) {
    setRerenderingVariantId(variantId);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/campaigns/${initialData.campaign.id}/variants/${variantId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error ?? "画像の再生成に失敗しました。",
        });
        return;
      }
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? json.data : v))
      );
    } catch {
      setNotice({ type: "error", text: "画像の更新中にエラーが発生しました。" });
    } finally {
      setRerenderingVariantId(null);
    }
  }

  async function handleDownloadAllSelected() {
    const targets = platformVariants.filter((v) => v.selected && v.url);
    if (targets.length === 0) return;
    setDownloadingAll(true);
    try {
      for (const variant of targets) {
        const link = document.createElement("a");
        link.href = `/api/campaigns/${initialData.campaign.id}/variants/${variant.id}/download`;
        link.download = "";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } finally {
      setDownloadingAll(false);
    }
  }

  function handleFocalClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!activeVariant || activeVariant.fitMode !== "smart_crop") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const focalX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const focalY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    patchVariant(activeVariant.id, { focalX, focalY });
  }

  function addHashtag() {
    const raw = newTag.trim();
    if (!raw) return;
    const tag = raw.startsWith("#") ? raw : `#${raw}`;
    if (!currentPost.hashtags.includes(tag)) {
      updateLocalPost({ hashtags: [...currentPost.hashtags, tag] });
    }
    setNewTag("");
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-5">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t("Dashboard に戻る", "Back to Dashboard")}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              {campaignTitle}
            </h1>
            <span className="text-[11px] font-medium uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700">
              {campaignStatus.replace("_", " ")}
            </span>
            <span className="text-[11px] font-medium uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
              Dry-Run
            </span>
          </div>
          <p className="text-xs text-zinc-500">
            {isVideoCampaign
              ? "Video / Reels"
              : initialData.campaign.postType === "carousel"
                ? `Carousel (${initialData.mediaAssets.length} 枚)`
                : "Single Image"}{" "}
            ・各プラットフォームのメディア比率と日本語コピーを個別に調整できます。
          </p>
        </div>

        {/* View Mode Toggle + Publish All */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            disabled={publishingAll || publishing}
            onClick={handlePublishAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {publishingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {t(
              "4SNSまとめて公開 (Sandbox)",
              "Publish All 4 (Sandbox)"
            )}
          </button>

          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("brief")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                viewMode === "brief"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              {t("ブリーフ・素材", "Brief & Source")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("edit")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                viewMode === "edit"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {t("編集モード", "Edit Mode")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("side_by_side")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                viewMode === "side_by_side"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {t("4SNS一括プレビュー", "4-SNS Preview")}
            </button>
          </div>
        </div>
      </header>

      {viewMode === "brief" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("元のブリーフを編集", "Edit Saved Brief & Settings")}
            </h2>

            {notice && (
              <div
                role={notice.type === "error" ? "alert" : "status"}
                aria-live="polite"
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm",
                  notice.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-800"
                )}
              >
                {notice.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t("キャンペーンタイトル", "Campaign Title")}
              </label>
              <input
                type="text"
                value={briefTitle}
                onChange={(e) => setBriefTitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t("元ブリーフ・伝えたい内容", "Raw Brief / Key Message")}
              </label>
              <textarea
                rows={7}
                value={briefRaw}
                onChange={(e) => setBriefRaw(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("目的 / ゴール", "Goal / Objective")}
                </label>
                <input
                  type="text"
                  value={briefGoal}
                  onChange={(e) => setBriefGoal(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("リンク先URL", "Target URL")}
                </label>
                <input
                  type="url"
                  value={briefUrl}
                  onChange={(e) => setBriefUrl(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t("生成する投稿の言語（Output Language）", "Output Post Language")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {OUTPUT_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setBriefLang(lang)}
                    className={cn(
                      "px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                      briefLang === lang
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                    )}
                  >
                    {lang === "auto"
                      ? t("Auto（自動判定）", "Auto-detect")
                      : lang === "ja"
                        ? "日本語"
                        : lang === "th"
                          ? "ภาษาไทย"
                          : "English"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-zinc-700">
                  {t(
                    "SNS別の切り口・Context指定（任意）",
                    "Per-Platform Context / Angle Overrides (Optional)"
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-zinc-400">
                    {t("テンプレート適用:", "Apply Template Angles:")}
                  </span>
                  {CAMPAIGN_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setBriefAngles({
                          linkedin:
                            locale === "en"
                              ? tpl.platformAngles.linkedin.en
                              : tpl.platformAngles.linkedin.ja,
                          x:
                            locale === "en"
                              ? tpl.platformAngles.x.en
                              : tpl.platformAngles.x.ja,
                          facebook:
                            locale === "en"
                              ? tpl.platformAngles.facebook.en
                              : tpl.platformAngles.facebook.ja,
                          instagram:
                            locale === "en"
                              ? tpl.platformAngles.instagram.en
                              : tpl.platformAngles.instagram.ja,
                        });
                        if (!briefGoal.trim()) {
                          setBriefGoal(
                            locale === "en"
                              ? tpl.defaultGoalEn
                              : tpl.defaultGoalJa
                          );
                        }
                      }}
                      className="px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-[10px] font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                    >
                      {locale === "en"
                        ? tpl.titleEn.split(" / ")[0]
                        : tpl.titleJa.split(" (")[0]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PLATFORMS.map((platform) => (
                  <div key={platform}>
                    <label className="block text-[11px] text-zinc-500 mb-1">
                      {PLATFORM_SPECS[platform].label}
                    </label>
                    <input
                      type="text"
                      value={briefAngles[platform]}
                      onChange={(e) =>
                        setBriefAngles((prev) => ({
                          ...prev,
                          [platform]: e.target.value,
                        }))
                      }
                      placeholder={t(
                        "このSNSで強調したい視点...",
                        "Angle or context focus for this platform..."
                      )}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={savingBrief}
                onClick={() => handleSaveBrief(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {t("ブリーフのみ保存", "Save Brief")}
              </button>
              <button
                type="button"
                disabled={savingBrief}
                onClick={() => handleSaveBrief(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                {savingBrief ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {(() => {
                  const enabledCount =
                    posts.filter((p) => p.enabled).length || posts.length;
                  return t(
                    `保存して${enabledCount}SNSを再生成`,
                    `Save & Regenerate ${enabledCount} Platform${enabledCount === 1 ? "" : "s"}`
                  );
                })()}
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-3 h-fit">
            <h2 className="text-base font-semibold text-zinc-900">
              {t("アップロード済み元素材", "Uploaded Source Media")}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {mediaAssets.map((asset, idx) => (
                <div
                  key={asset.id}
                  className="rounded-lg border border-zinc-200 overflow-hidden bg-zinc-100 relative"
                >
                  {asset.mediaType === "video" ||
                  asset.mimeType.startsWith("video/") ? (
                    <video
                      src={asset.url}
                      controls
                      muted
                      playsInline
                      className="w-full h-32 object-cover bg-black"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.url}
                      alt={`Source ${idx + 1}`}
                      className="w-full h-32 object-cover"
                    />
                  )}
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-mono">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : viewMode === "side_by_side" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
            <div className="text-xs text-zinc-600">
              {previewReadingMode === "collapsed"
                ? t(
                    "実際のフィードで折りたたまれる見え方（さらに表示 / 続きを読む）を確認できます。",
                    "Showing how each post folds on real feeds (See more / more)."
                  )
                : t(
                    "4SNSすべての本文とハッシュタグを全文表示しています。",
                    "Showing full expanded captions and hashtags across all 4 platforms."
                  )}
            </div>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewReadingMode("collapsed")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  previewReadingMode === "collapsed"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                )}
              >
                {t("フィード表示（省略）", "Feed View (Collapsed)")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewReadingMode("full")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  previewReadingMode === "full"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                )}
              >
                {t("全文表示（Full Reading）", "Full Reading")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {PLATFORMS.map((platform) => {
              const p = posts.find((x) => x.platform === platform)!;
              const pVariants = variants.filter((v) => v.platformPostId === p.id);
              return (
                <SocialFeedMockup
                  key={platform}
                  platform={platform}
                  post={p}
                  variants={pVariants}
                  brandName={DEFAULT_BRAND_GUIDELINES.brandName}
                  readingMode={previewReadingMode}
                  onEditClick={() => {
                    setActivePlatform(platform);
                    setActiveVariantIdx(0);
                    setViewMode("edit");
                  }}
                />
              );
            })}
          </div>
        </div>
      ) : (
      <>
      {/* Platform tabs */}
      <div className="flex flex-wrap gap-2">
        {PLATFORMS.map((platform) => {
          const p = posts.find((x) => x.platform === platform)!;
          const s = PLATFORM_SPECS[platform];
          const isActive = activePlatform === platform;
          return (
            <button
              key={platform}
              type="button"
              onClick={() => {
                setActivePlatform(platform);
                setActiveVariantIdx(0);
                setToneResult(null);
                setHookVariants([]);
                setNotice(null);
              }}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer",
                isActive
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
              )}
            >
            <div className="flex items-center gap-2">
              <span>{s.label}</span>
              {isPostDirty(p) && (
                <span
                  title={t("未保存の変更があります", "Unsaved changes")}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-semibold"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  {t("未保存", "Unsaved")}
                </span>
              )}
            </div>
              {p.reviewNotes?.trim() && (
                <MessageSquareText
                  className={cn(
                    "w-3.5 h-3.5",
                    isActive ? "text-amber-300" : "text-amber-600"
                  )}
                />
              )}
              <span
                className={cn(
                  "text-[10px] px-1.5 py-0.5 rounded-full uppercase",
                  p.publishStatus === "scheduled"
                    ? "bg-indigo-100 text-indigo-800"
                    : p.publishStatus === "approved"
                      ? "bg-emerald-100 text-emerald-800"
                      : isActive
                        ? "bg-zinc-700 text-zinc-200"
                        : "bg-zinc-100 text-zinc-500"
                )}
              >
                {p.publishStatus}
              </span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Left: Processed Image Preview & Interactive Focal Point OR Live SNS Mockup */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => setLeftTab("media")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  leftTab === "media"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                <Crosshair className="w-3.5 h-3.5" />
                {t("メディア編集", "Media Editor")}
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("preview")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  leftTab === "preview"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                <Eye className="w-3.5 h-3.5" />
                {t("SNSフィードプレビュー", "Feed Preview")}
              </button>
            </div>
            {leftTab === "preview" && (
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewReadingMode("collapsed")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                    previewReadingMode === "collapsed"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  {t("省略", "Folded")}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReadingMode("full")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                    previewReadingMode === "full"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  {t("全文", "Full")}
                </button>
              </div>
            )}
            {leftTab === "media" && activeVariant && (
              <div className="flex flex-wrap items-center gap-2">
                {activeVariant.url && (
                  <a
                    href={`/api/campaigns/${initialData.campaign.id}/variants/${activeVariant.id}/download`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    {t("画像を保存", "Download")}
                  </a>
                )}
                {selectedCount > 1 && (
                  <button
                    type="button"
                    disabled={downloadingAll}
                    onClick={() => void handleDownloadAllSelected()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 bg-white text-[11px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingAll ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    {t(
                      `選択中(${selectedCount}枚)を保存`,
                      `Download All (${selectedCount})`
                    )}
                  </button>
                )}
                {!isVideoCampaign && activeAsset?.url && (
                  <button
                    type="button"
                    disabled={rerenderingVariantId === activeVariant.id}
                    onClick={() => setCropperOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Crop className="w-3 h-3" />
                    {t("切り抜き・回転", "Crop & Adjust")}
                  </button>
                )}
                {!isVideoCampaign && mediaAssets.length < 10 && (
                  <>
                    <input
                      ref={addMediaInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleAddImages(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={uploadingMedia}
                      onClick={() => addMediaInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 bg-white text-[11px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingMedia ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3 h-3" />
                      )}
                      {t("画像を追加", "Add Images")}
                    </button>
                  </>
                )}
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                  {activeVariant.aspectRatio}
                </span>
              </div>
            )}
          </div>

          {leftTab === "preview" ? (
            <SocialFeedMockup
              platform={activePlatform}
              post={currentPost}
              variants={platformVariants}
              brandName={DEFAULT_BRAND_GUIDELINES.brandName}
              readingMode={previewReadingMode}
            />
          ) : (
          <>
          {activeVariant && (
            <div className="relative rounded-xl border border-zinc-200 bg-zinc-100 overflow-hidden flex items-center justify-center min-h-[280px]">
              {activeVariant.url ? (
                isVideoCampaign ? (
                  <video
                    key={activeVariant.url}
                    src={activeVariant.url}
                    controls
                    playsInline
                    className="max-h-[420px] w-auto rounded-lg bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeVariant.url}
                    alt="Processed preview"
                    className="max-h-[420px] w-auto object-contain"
                  />
                )
              ) : null}
              {rerenderingVariantId === activeVariant.id && (
                <div className="absolute inset-0 bg-white/75 flex items-center justify-center gap-2 text-xs font-medium text-zinc-800">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isVideoCampaign ? "動画を変換中..." : "画像を再生成中..."}
                </div>
              )}
            </div>
          )}

          {/* Carousel thumbnail selector & drag-and-drop reorder/delete controls */}
          {!isVideoCampaign && platformVariants.length > 0 && (() => {
            const selectedOrderMap = new Map<string, number>();
            let nextOrder = 1;
            for (const v of platformVariants) {
              if (v.selected) {
                selectedOrderMap.set(v.id, nextOrder++);
              }
            }
            return (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-700">
                  {t(
                    `画像管理・並び替え（${selectedCount} / ${spec.maxImages} 枚上限）`,
                    `Manage & Reorder Images (${selectedCount} / ${spec.maxImages} max)`
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {platformVariants.length > 1 && (
                    <span className="text-[11px] text-zinc-500">
                      {t("ドラッグで並び替え可", "Drag to reorder")}
                    </span>
                  )}
                  {isOverMaxImages && (
                    <span className="text-red-600 font-medium">
                      {t("上限を超えています", "Over limit")}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {platformVariants.map((variant, idx) => {
                  const selectedRank = selectedOrderMap.get(variant.id);
                  const isDragging = draggedVariantId === variant.id;
                  const isDragOver =
                    dragOverVariantId === variant.id &&
                    draggedVariantId !== null &&
                    draggedVariantId !== variant.id;
                  return (
                  <div
                    key={variant.id}
                    draggable={platformVariants.length > 1}
                    onDragStart={(e) => {
                      setDraggedVariantId(variant.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", variant.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggedVariantId || draggedVariantId === variant.id)
                        return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setDragOverVariantId(variant.id);
                    }}
                    onDragLeave={() => {
                      setDragOverVariantId((prev) =>
                        prev === variant.id ? null : prev
                      );
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromId =
                        draggedVariantId ||
                        e.dataTransfer.getData("text/plain");
                      setDragOverVariantId(null);
                      setDraggedVariantId(null);
                      if (fromId && fromId !== variant.id) {
                        void handleReorderByIds(fromId, variant.id);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedVariantId(null);
                      setDragOverVariantId(null);
                    }}
                    className={cn(
                      "rounded-lg border p-1.5 bg-white space-y-1.5 transition-all",
                      idx === safeIdx
                        ? "border-zinc-900 shadow-xs"
                        : "border-zinc-200 hover:border-zinc-300",
                      !variant.selected && "opacity-60",
                      isDragging && "opacity-40 scale-95",
                      isDragOver &&
                        "border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-50/40"
                    )}
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setActiveVariantIdx(idx)}
                        className="block rounded-md overflow-hidden cursor-pointer"
                      >
                        {variant.url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={variant.url}
                            alt={`Variant ${idx + 1}`}
                            draggable={false}
                            loading="lazy"
                            decoding="async"
                            className="w-20 h-20 object-cover select-none"
                          />
                        )}
                      </button>
                      <span
                        className={cn(
                          "absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-bold leading-none shadow-xs pointer-events-none",
                          selectedRank === 1
                            ? "bg-zinc-900 text-white"
                            : selectedRank
                              ? "bg-zinc-800/90 text-white"
                              : "bg-zinc-200/95 text-zinc-600"
                        )}
                      >
                        {selectedRank === 1
                          ? `1 · ${t("表紙", "Cover")}`
                          : selectedRank ?? "-"}
                      </span>
                      {platformVariants.length > 1 && (
                        <span
                          title={t("ドラッグして移動", "Drag to reorder")}
                          className="absolute top-1 right-1 p-0.5 rounded bg-black/55 text-white cursor-grab active:cursor-grabbing"
                        >
                          <GripVertical className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <label className="inline-flex items-center gap-1 text-[10px] text-zinc-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={variant.selected}
                          onChange={(e) =>
                            patchVariant(variant.id, {
                              selected: e.target.checked,
                            })
                          }
                        />
                        {selectedRank ? `#${selectedRank}` : t("除外", "Skip")}
                      </label>
                      {mediaAssets.length > 1 && (
                        <button
                          type="button"
                          disabled={uploadingMedia}
                          onClick={() => void handleDeleteAsset(variant.mediaAssetId)}
                          className="p-0.5 rounded border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                          aria-label={t(`画像${idx + 1}を削除`, `Remove image ${idx + 1}`)}
                          title={t("画像を削除", "Remove image")}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                    {platformVariants.length > 1 && (
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleReorderVariant(idx, -1)}
                          className="flex-1 py-0.5 rounded border border-zinc-200 text-[10px] text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                          aria-label={t(`画像${idx + 1}を左へ移動`, `Move image ${idx + 1} left`)}
                          title={t("左へ移動", "Move left")}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          disabled={idx === platformVariants.length - 1}
                          onClick={() => void handleReorderVariant(idx, 1)}
                          className="flex-1 py-0.5 rounded border border-zinc-200 text-[10px] text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                          aria-label={t(`画像${idx + 1}を右へ移動`, `Move image ${idx + 1} right`)}
                          title={t("右へ移動", "Move right")}
                        >
                          →
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
            );
          })()}

          {/* Fit mode & Ratio controls */}
          {activeVariant && (
            <div className="space-y-4 pt-3 border-t border-zinc-100">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-700">
                    Fit Mode
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {t(
                      "SNS比率に画像をどう合わせるかを選択",
                      "Choose how your image fits the platform ratio"
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {FIT_MODES.map((m) => {
                    const isSelected = activeVariant.fitMode === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        disabled={rerenderingVariantId === activeVariant.id}
                        onClick={() =>
                          patchVariant(activeVariant.id, { fitMode: m.value })
                        }
                        className={cn(
                          "text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer space-y-0.5",
                          isSelected
                            ? "bg-zinc-900 text-white border-zinc-900"
                            : "bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50"
                        )}
                      >
                        <div className="text-xs font-semibold">{m.label}</div>
                        <div
                          className={cn(
                            "text-[10px] leading-snug",
                            isSelected ? "text-zinc-300" : "text-zinc-500"
                          )}
                        >
                          {locale === "en" ? m.descEn : m.descJa}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode-specific creative controls (images) */}
              {!isVideoCampaign && activeVariant.fitMode === "blur_pad" && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-700">
                      {t("背景のぼかし強度", "Blur Strength")}
                    </span>
                    <div className="flex gap-1.5">
                      {BLUR_STRENGTH_PRESETS.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          onClick={() => {
                            setBlurSigma(preset.value);
                            void patchVariant(activeVariant.id, {
                              blurSigma: preset.value,
                              blurBrightness,
                            });
                          }}
                          className={cn(
                            "flex-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer",
                            blurSigma === preset.value
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                          )}
                        >
                          {locale === "en" ? preset.labelEn : preset.labelJa}{" "}
                          <span className="font-mono opacity-75">
                            {preset.value}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-700">
                      {t("背景の明るさ", "Background Brightness")}
                    </span>
                    <div className="flex gap-1.5">
                      {BLUR_BRIGHTNESS_PRESETS.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          onClick={() => {
                            setBlurBrightness(preset.value);
                            void patchVariant(activeVariant.id, {
                              blurSigma,
                              blurBrightness: preset.value,
                            });
                          }}
                          className={cn(
                            "flex-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer",
                            Math.abs(blurBrightness - preset.value) < 0.01
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                          )}
                        >
                          {locale === "en" ? preset.labelEn : preset.labelJa}{" "}
                          <span className="font-mono opacity-75">
                            {preset.value}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {!isVideoCampaign && activeVariant.fitMode === "solid_pad" && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-700">
                      {t("フレーム背景色", "Background Color")}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {SOLID_BG_SWATCHES.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          title={`${swatch.label} (${swatch.hex})`}
                          onClick={() => {
                            setBrandBgHex(swatch.hex);
                            void patchVariant(activeVariant.id, {
                              brandBgHex: swatch.hex,
                              padPercent,
                            });
                          }}
                          className={cn(
                            "w-7 h-7 rounded-full border-2 transition-transform cursor-pointer",
                            brandBgHex.toLowerCase() ===
                              swatch.hex.toLowerCase()
                              ? "border-zinc-900 scale-110 ring-2 ring-zinc-900/20"
                              : "border-zinc-300 hover:scale-105"
                          )}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                      <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11px] font-mono text-zinc-700 cursor-pointer">
                        <input
                          type="color"
                          value={brandBgHex}
                          onChange={(e) => {
                            const hex = e.target.value;
                            setBrandBgHex(hex);
                          }}
                          onBlur={(e) => {
                            void patchVariant(activeVariant.id, {
                              brandBgHex: e.target.value,
                              padPercent,
                            });
                          }}
                          className="w-4 h-4 rounded border-0 p-0 cursor-pointer bg-transparent"
                        />
                        {brandBgHex.toUpperCase()}
                      </label>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-700">
                      {t("フレーム余白（Margin）", "Frame Margin")}
                    </span>
                    <div className="flex gap-1.5">
                      {FRAME_MARGIN_PRESETS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          onClick={() => {
                            setPadPercent(pct);
                            void patchVariant(activeVariant.id, {
                              brandBgHex,
                              padPercent: pct,
                            });
                          }}
                          className={cn(
                            "flex-1 px-2.5 py-1.5 rounded-md border text-[11px] font-mono font-medium transition-colors cursor-pointer",
                            padPercent === pct
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                          )}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-700">
                  {t("比率 / 切り抜き", "Aspect Ratio / Crop")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {allowedRatios.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      disabled={rerenderingVariantId === activeVariant.id}
                      onClick={() =>
                        patchVariant(activeVariant.id, { aspectRatio: ratio })
                      }
                      className={cn(
                        "px-2.5 py-1.5 rounded-lg border text-xs font-mono font-medium transition-colors cursor-pointer",
                        activeVariant.aspectRatio === ratio
                          ? "bg-zinc-900 text-white border-zinc-900"
                          : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                      )}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
                {!isVideoCampaign && activeAsset?.url && (
                  <button
                    type="button"
                    disabled={rerenderingVariantId === activeVariant.id}
                    onClick={() => setCropperOpen(true)}
                    className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-zinc-50 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    {t(
                      "ドラッグで切り抜き・回転・反転",
                      "Visual Crop, Rotate & Flip"
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Interactive Focal Point Picker (Image) or Presets (Video) */}
          {activeVariant &&
            activeAsset &&
            activeVariant.fitMode === "smart_crop" &&
            (isVideoCampaign ? (
              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                    <Crosshair className="w-3.5 h-3.5" />
                    {t("動画クロップ基準（FFmpeg Smart Crop）", "Video Crop Anchor (FFmpeg Smart Crop)")}
                  </span>
                  <span className="font-mono text-zinc-500">
                    ({Math.round(activeVariant.focalX * 100)}%,{" "}
                    {Math.round(activeVariant.focalY * 100)}%)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] text-zinc-500">
                      {t("横位置 (X)", "Horizontal (X)")}
                    </span>
                    <div className="flex gap-1.5">
                      {[
                        { label: t("左", "Left"), value: 0.2 },
                        { label: t("中央", "Center"), value: 0.5 },
                        { label: t("右", "Right"), value: 0.8 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          onClick={() =>
                            patchVariant(activeVariant.id, { focalX: opt.value })
                          }
                          className={cn(
                            "flex-1 py-1.5 rounded-md border text-xs cursor-pointer",
                            Math.abs(activeVariant.focalX - opt.value) < 0.1
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-zinc-500">
                      {t("縦位置 (Y)", "Vertical (Y)")}
                    </span>
                    <div className="flex gap-1.5">
                      {[
                        { label: t("上", "Top"), value: 0.2 },
                        { label: t("中央", "Center"), value: 0.5 },
                        { label: t("下", "Bottom"), value: 0.8 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          disabled={rerenderingVariantId === activeVariant.id}
                          onClick={() =>
                            patchVariant(activeVariant.id, { focalY: opt.value })
                          }
                          className={cn(
                            "flex-1 py-1.5 rounded-md border text-xs cursor-pointer",
                            Math.abs(activeVariant.focalY - opt.value) < 0.1
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 pt-3 border-t border-zinc-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                    <Crosshair className="w-3.5 h-3.5" />
                    {t(
                      "Focal Point Picker（元画像をクリックして中心を変更）",
                      "Focal Point Picker (click original image to move center)"
                    )}
                  </span>
                  <span className="font-mono text-zinc-500">
                    ({Math.round(activeVariant.focalX * 100)}%,{" "}
                    {Math.round(activeVariant.focalY * 100)}%)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FOCAL_ANCHOR_PRESETS.map((anchor) => {
                    const isSelected =
                      Math.abs(activeVariant.focalX - anchor.x) < 0.08 &&
                      Math.abs(activeVariant.focalY - anchor.y) < 0.08;
                    return (
                      <button
                        key={anchor.id}
                        type="button"
                        disabled={rerenderingVariantId === activeVariant.id}
                        onClick={() =>
                          void patchVariant(activeVariant.id, {
                            focalX: anchor.x,
                            focalY: anchor.y,
                          })
                        }
                        className={cn(
                          "px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer",
                          isSelected
                            ? "bg-zinc-900 text-white border-zinc-900"
                            : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                        )}
                      >
                        {locale === "en" ? anchor.labelEn : anchor.labelJa}
                      </button>
                    );
                  })}
                </div>
                <div
                  onClick={handleFocalClick}
                  className="relative inline-block w-full max-w-sm rounded-lg border border-zinc-200 overflow-hidden cursor-crosshair select-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeAsset.url}
                    alt="Original focal source"
                    className="w-full h-auto block pointer-events-none"
                  />
                  <div
                    className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-2 border-white bg-zinc-900/60 shadow-md flex items-center justify-center pointer-events-none"
                    style={{
                      left: `${activeVariant.focalX * 100}%`,
                      top: `${activeVariant.focalY * 100}%`,
                    }}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-white" />
                  </div>
                </div>
              </div>
            ))}
          </>
          )}
        </section>

        {/* Right: Japanese Copy Editor & Approval */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                {t("Copy Editor", "Copy Editor")}
              </h2>
              <p className="text-xs text-zinc-500">{spec.toneSummaryJp}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPost()}
                disabled={
                  !currentPost.editedCaptionJp.trim() &&
                  currentPost.hashtags.length === 0
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
              >
                {copiedPost ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedPost
                  ? t("コピー済み", "Copied")
                  : t("全文コピー", "Copy Post")}
              </button>
              <button
                type="button"
                disabled={
                  checkingTone || !currentPost.editedCaptionJp.trim()
                }
                onClick={handleCheckTone}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
              >
                {checkingTone ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                {t("品質チェック", "Check Tone / JP")}
              </button>
              <button
                type="button"
                disabled={
                  generatingHooks || !currentPost.editedCaptionJp.trim()
                }
                onClick={handleGenerateHooks}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                {generatingHooks ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                {t("フック3案", "3 Hooks")}
              </button>
              {currentPost.editedCaptionJp !== currentPost.generatedCaptionJp && (
                <button
                  type="button"
                  onClick={() => setShowAiDiff((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer",
                    showAiDiff
                      ? "bg-indigo-50 border-indigo-200 text-indigo-800"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  )}
                >
                  <GitCompare className="w-3 h-3" />
                  {t("AI差分", "AI Diff")}
                </button>
              )}
              <button
                type="button"
                disabled={
                  savingExample || currentPost.editedCaptionJp.trim().length < 5
                }
                onClick={handleSaveBrandExample}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                {savingExample ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <BookOpenCheck className="w-3 h-3" />
                )}
                {t("お手本に追加", "Save as Brand Example")}
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPost.enabled}
                  onChange={(e) => updateLocalPost({ enabled: e.target.checked })}
                />
                {t("配信対象", "Enabled")}
              </label>
            </div>
          </div>

          {hookVariants.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-amber-950 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  {t("冒頭フック3案（クリックして反映）", "3 Hook Variants (click to apply)")}
                </span>
                <button
                  type="button"
                  onClick={() => setHookVariants([])}
                  className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  aria-label="Close hook picker"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {hookVariants.map((hook, idx) => (
                  <button
                    key={`${hook.style}-${idx}`}
                    type="button"
                    onClick={() => applyHookVariant(hook.text)}
                    className="w-full text-left rounded-md border border-amber-200 bg-white px-2.5 py-2 hover:bg-amber-50 hover:border-amber-300 transition-colors cursor-pointer space-y-0.5"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                      {hook.style}
                    </div>
                    <div className="text-xs text-zinc-800 leading-snug">
                      {hook.text}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            rows={10}
            value={currentPost.editedCaptionJp}
            onChange={(e) =>
              updateLocalPost({ editedCaptionJp: e.target.value })
            }
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
          />

          {(activePlatform === "linkedin" ||
            activePlatform === "instagram" ||
            activePlatform === "facebook") && (
            <div
              className={cn(
                "flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px]",
                openingCharCount > foldLineLimit
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-zinc-200 bg-zinc-50 text-zinc-600"
              )}
            >
              <span className="inline-flex items-center gap-1.5">
                {openingCharCount > foldLineLimit && (
                  <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                )}
                {t(
                  "冒頭「さらに表示 / 続きを読む」目安",
                  "Fold-line (See more) opening check"
                )}
              </span>
              <span className="font-mono font-semibold">
                {openingCharCount} / {foldLineLimit}
                {openingCharCount > foldLineLimit
                  ? t("（折り返し注意）", " (truncated)")
                  : ""}
              </span>
            </div>
          )}

          {/* AI Original vs Human Edited Diff */}
          {showAiDiff &&
            currentPost.editedCaptionJp !== currentPost.generatedCaptionJp && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-indigo-900 inline-flex items-center gap-1.5">
                    <GitCompare className="w-3.5 h-3.5" />
                    {t("AI生成オリジナルとの比較", "AI Original vs Edited")}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      updateLocalPost({
                        editedCaptionJp: currentPost.generatedCaptionJp,
                      });
                      setShowAiDiff(false);
                    }}
                    className="text-[11px] font-medium text-indigo-700 hover:underline cursor-pointer"
                  >
                    {t("AI案に戻す", "Reset to AI Original")}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div className="rounded border border-zinc-200 bg-white p-2.5 space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-zinc-400">
                      AI Original
                    </div>
                    <p className="whitespace-pre-wrap text-[11px] text-zinc-600 leading-relaxed max-h-40 overflow-y-auto">
                      {currentPost.generatedCaptionJp}
                    </p>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-emerald-700">
                      Edited
                    </div>
                    <p className="whitespace-pre-wrap text-[11px] text-zinc-800 leading-relaxed max-h-40 overflow-y-auto">
                      {currentPost.editedCaptionJp}
                    </p>
                  </div>
                </div>
              </div>
            )}

          {/* Review Notes / Japanese Proofread Comments */}
          {toneResult && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border",
                      toneResult.score >= 85
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : toneResult.score >= 65
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-red-50 text-red-700 border-red-200"
                    )}
                  >
                    {toneResult.score}/100
                  </span>
                  <span className="font-semibold text-indigo-950">
                    {t("日本語・トーンチェック結果", "Tone & Japanese Check")}
                  </span>
                  <span className="text-[10px] text-zinc-400 uppercase font-mono">
                    {toneResult.aiSource}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setToneResult(null)}
                  className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  aria-label="Close tone check"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-zinc-700 leading-relaxed">
                {toneResult.summary}
              </p>
              {toneResult.issues.length > 0 && (
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-900">
                  {toneResult.issues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              )}
              {toneResult.improvedCaption.trim() &&
                toneResult.improvedCaption.trim() !==
                  currentPost.editedCaptionJp.trim() && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        updateLocalPost({
                          editedCaptionJp: toneResult.improvedCaption,
                        });
                        setToneResult(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-[11px] font-medium text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      {t("修正案を反映", "Apply Suggested Fix")}
                    </button>
                  </div>
                )}
            </div>
          )}

          <details
            key={`notes-${activePlatform}`}
            open={Boolean(currentPost.reviewNotes?.trim())}
            className="group rounded-lg border border-zinc-200 bg-zinc-50/70"
          >
            <summary className="list-none cursor-pointer px-3 py-2.5 flex items-center justify-between gap-2 select-none">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                <MessageSquareText className="w-3.5 h-3.5" />
                {t(
                  "レビュー・日本語チェックメモ",
                  "Review / Japanese Proofread Notes"
                )}
                {currentPost.reviewNotes?.trim() && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
              </span>
              <span className="inline-flex items-center gap-2">
                {currentPost.approvedBy && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                    Approved by {currentPost.approvedBy}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500 transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="px-3 pb-3 space-y-2 border-t border-zinc-200/70 pt-2">
              <textarea
                rows={2}
                value={currentPost.reviewNotes ?? ""}
                onChange={(e) => updateLocalPost({ reviewNotes: e.target.value })}
                placeholder={t(
                  "例: 敬語がやや硬いため、語尾をもう少し親しみやすく調整してください。",
                  "e.g. Polish Japanese keigo slightly warmer before approving."
                )}
                className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveReviewNotes}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                >
                  {savingNotes && <Loader2 className="w-3 h-3 animate-spin" />}
                  {t("メモを保存", "Save Note")}
                </button>
              </div>
            </div>
          </details>

          {/* X Weighted Counter */}
          {activePlatform === "x" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">
                  X Weighted Counter
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold",
                    xWeight > X_MAX_WEIGHT ? "text-red-600" : "text-zinc-900"
                  )}
                >
                  {xWeight} / {X_MAX_WEIGHT}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    xWeight > X_MAX_WEIGHT ? "bg-red-500" : "bg-zinc-900"
                  )}
                  style={{
                    width: `${Math.min(100, (xWeight / X_MAX_WEIGHT) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* NG Words Alert */}
          {matchedNgWords.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              NGワード検出: {matchedNgWords.join("、")}
            </div>
          )}

          {/* Pre-Publish PII & NDA Security Scanner Alert */}
          {securityFindings.length > 0 && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-700" />
                {t(
                  "機密情報・個人情報 (PII / NDA) の可能性を検出しました",
                  "Pre-Publish PII / NDA Leak Warning"
                )}
              </div>
              <ul className="space-y-0.5 text-[11px] list-disc list-inside">
                {securityFindings.map((finding, idx) => (
                  <li key={`${finding.type}-${idx}`}>
                    <span className="font-semibold">{finding.label}:</span>{" "}
                    <span className="font-mono">{finding.value}</span>
                  </li>
                ))}
              </ul>
              {hasBlockingSecurityIssue && (
                <p className="text-[11px] font-medium text-red-800">
                  {t(
                    "NDA機密ワードまたは社内URLが含まれています。公開前に必ず修正してください。",
                    "NDA term or internal URL detected — remove before publishing."
                  )}
                </p>
              )}
            </div>
          )}

          {/* Hashtags */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-700">Hashtags</span>
            <div className="flex flex-wrap gap-1.5">
              {currentPost.hashtags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-xs text-zinc-800"
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={t(`${tag}を削除`, `Remove ${tag}`)}
                    onClick={() =>
                      updateLocalPost({
                        hashtags: currentPost.hashtags.filter((t) => t !== tag),
                      })
                    }
                    className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addHashtag();
                  }
                }}
                placeholder={t("#ハッシュタグを追加", "Add #hashtag")}
                className="flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={addHashtag}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t("追加", "Add")}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              {t(
                "推奨ハッシュタグ構成: Big 1–2 / Mid 2–3 / Brand 1",
                "JP Hashtag Mix Hint: Big 1–2 / Mid 2–3 / Brand 1"
              )}
            </p>
          </div>

          {/* Regenerate (collapsible secondary tool) */}
          <details className="group rounded-lg border border-zinc-200 bg-zinc-50/50">
            <summary className="list-none cursor-pointer px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-zinc-700 select-none">
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-zinc-500" />
                {t(
                  "AI Regenerate（このプラットフォームのみ再生成）",
                  "AI Regenerate (this platform only)"
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-3 pb-3 pt-2 border-t border-zinc-200/70 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder={t(
                    "例: もっと簡潔に、少し親しみやすく",
                    "e.g. Make it shorter and friendlier"
                  )}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={cn("w-3.5 h-3.5", regenerating && "animate-spin")}
                  />
                  {t("再生成", "Regenerate")}
                </button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={publishing || savingPost}
                  onClick={() => handlePublish(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 bg-white text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                  title="失敗・リトライ動作をテストします"
                >
                  {t("失敗テスト（QA用）", "Simulate Error (QA)")}
                </button>
              </div>
            </div>
          </details>

          {/* Published / Failed status banner */}
          {currentPost.publishStatus === "published" && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 space-y-0.5">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t("公開済み", "Published")}
              </div>
              {currentPost.externalPostId && (
                <div className="font-mono text-[11px] opacity-90 truncate">
                  ID: {currentPost.externalPostId}
                </div>
              )}
              {currentPost.externalPostUrl &&
                (currentPost.externalPostUrl.startsWith("/") ? (
                  <Link
                    href={currentPost.externalPostUrl}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-900 underline hover:text-emerald-700"
                  >
                    {t("Sandbox Feed で確認する →", "View in Sandbox Feed →")}
                  </Link>
                ) : (
                  <a
                    href={currentPost.externalPostUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] underline opacity-90 truncate"
                  >
                    {currentPost.externalPostUrl}
                  </a>
                ))}
            </div>
          )}

          {currentPost.publishStatus === "failed" && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t("配信エラー", "Publish Error")}
              </div>
              <p>
                {currentPost.errorMessage ??
                  t("公開処理に失敗しました。", "Failed to publish post.")}
              </p>
            </div>
          )}

          {/* Sticky Actions: Save, Approve, Schedule, Publish / Retry */}
          <div className="sticky bottom-3 z-20 rounded-xl border border-zinc-200 bg-white/95 backdrop-blur p-3 shadow-sm space-y-3 mt-auto">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={savingPost || publishing}
                onClick={() => savePost()}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer",
                  isPostDirty(currentPost)
                    ? "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
                    : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
                )}
              >
                <Save className="w-3.5 h-3.5" />
                {isPostDirty(currentPost)
                  ? t("保存（未保存あり）", "Save*")
                  : t("保存", "Save")}
              </button>
              <button
                type="button"
                disabled={savingPost || publishing || hasBlockingSecurityIssue}
                onClick={() =>
                  savePost({
                    publishStatus: "approved",
                    approvedAt: new Date().toISOString(),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve
              </button>
              {currentPost.publishStatus === "failed" ? (
                <button
                  type="button"
                  disabled={publishing || savingPost || hasBlockingSecurityIssue}
                  onClick={() =>
                    handlePublish(false, isRealLiveConnected ? "live" : "dry_run")
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {publishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Retry Publish
                </button>
              ) : isRealLiveConnected ? (
                <>
                  <button
                    type="button"
                    disabled={publishing || savingPost || hasBlockingSecurityIssue}
                    onClick={() => handlePublish(false, "live")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1877F2] text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {publishing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    {`Publish Live → ${activeConn?.accountName ?? spec.label}`}
                  </button>
                  <button
                    type="button"
                    disabled={publishing || savingPost}
                    onClick={() => handlePublish(false, "dry_run")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
                  >
                    Dry-Run (Sandbox)
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={publishing || savingPost}
                  onClick={() => handlePublish(false, "dry_run")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {publishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Publish Now (Dry-Run)
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <div className="flex flex-wrap items-center gap-1">
                {JST_PEAK_SLOTS.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() =>
                      setScheduleInput(
                        getNextJstPeakSlotLocalInput(slot.hourJst, slot.minuteJst)
                      )
                    }
                    className="px-2 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                  >
                    {locale === "en" ? slot.labelEn : slot.labelJa}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={savingPost || publishing}
                onClick={() =>
                  savePost({
                    publishStatus: "scheduled",
                    approvedAt: currentPost.approvedAt ?? new Date().toISOString(),
                    scheduledAt: scheduleInput
                      ? new Date(scheduleInput).toISOString()
                      : new Date(Date.now() + 3600_000).toISOString(),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Schedule (Dry-Run)
              </button>
            </div>
          </div>
        </section>
      </div>
      </>
      )}

      {cropperOpen && activeVariant && activeAsset?.url && (
        <VisualImageCropper
          imageUrl={activeAsset.url}
          initialAspectRatio={activeVariant.aspectRatio}
          saving={rerenderingVariantId === activeVariant.id}
          onCancel={() => setCropperOpen(false)}
          onApply={async (payload) => {
            await patchVariant(activeVariant.id, {
              cropRect: payload.cropRect,
              rotateDeg: payload.rotateDeg,
              flipH: payload.flipH,
              aspectRatio: payload.aspectRatio,
            });
            setCropperOpen(false);
          }}
        />
      )}

      {/* Floating Bottom-Right Toast Notification */}
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={cn(
            "fixed bottom-5 right-5 z-40 max-w-sm flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg backdrop-blur",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
              : "border-red-200 bg-red-50/95 text-red-900"
          )}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t("通知を閉じる", "Dismiss notification")}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
