"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ImagePlus,
  X,
  Sparkles,
  AlertTriangle,
  Loader2,
  ArrowUp,
  ArrowDown,
  LayoutTemplate,
  Link2,
} from "lucide-react";
import {
  CAMPAIGN_TEMPLATES,
  type CampaignTemplate,
  type CampaignTemplateId,
} from "@/lib/campaign-templates";
import {
  TONE_4E_MODES,
  TONE_4E_OPTIONS,
  type Tone4EMode,
} from "@/lib/japanese-marketing";
import {
  OUTPUT_LANGUAGES,
  PLATFORMS,
  PLATFORM_SPECS,
  type FitMode,
  type OutputLanguage,
  type Platform,
} from "@/types/domain";
import { cn } from "@/lib/utils";
import { buildUtmUrl } from "@/lib/utm";
import { useLanguage } from "@/components/i18n/language-provider";

interface LocalPreview {
  file: File;
  url: string;
}

const PLATFORM_ACTIVE_STYLES: Record<
  Platform,
  { card: string; subtext: string; check: string }
> = {
  linkedin: {
    card: "border-[#0A66C2] bg-[#0A66C2] text-white",
    subtext: "text-sky-100",
    check: "border-white bg-white text-[#0A66C2]",
  },
  x: {
    card: "border-black bg-black text-white",
    subtext: "text-zinc-300",
    check: "border-white bg-white text-black",
  },
  facebook: {
    card: "border-[#1877F2] bg-[#1877F2] text-white",
    subtext: "text-blue-100",
    check: "border-white bg-white text-[#1877F2]",
  },
  instagram: {
    card: "border-transparent bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",
    subtext: "text-pink-100",
    check: "border-white bg-white text-[#DD2A7B]",
  },
};

const FIT_MODE_OPTIONS: {
  value: FitMode;
  label: string;
  descJa: string;
  descEn: string;
}[] = [
  {
    value: "smart_crop",
    label: "Smart Focal Crop",
    descJa: "注目ポイント基準で自動クロップ",
    descEn: "Auto-crop around the detected focal point",
  },
  {
    value: "blur_pad",
    label: "Blur Padding",
    descJa: "元画像を切らずに背景ぼかし余白",
    descEn: "Keep full media with blurred background",
  },
  {
    value: "solid_pad",
    label: "Brand Color Pad",
    descJa: "元画像を切らずにブランド背景色",
    descEn: "Keep full media with brand solid color",
  },
];

const ANGLE_PLACEHOLDERS: Record<Platform, { ja: string; en: string }> = {
  linkedin: {
    ja: "例: ビジネス成果やUI改善の数値を中心に語る",
    en: "e.g. Focus on business impact & UX metrics",
  },
  x: {
    ja: "例: 1つの学びをシャープな一言で伝える",
    en: "e.g. One sharp insight or takeaway",
  },
  facebook: {
    ja: "例: チームの開発ストーリーや想いを温かく紹介",
    en: "e.g. Team story & behind-the-scenes warmth",
  },
  instagram: {
    ja: "例: ビジュアルのこだわりや余白設計を短く紹介",
    en: "e.g. Visual craft & design aesthetic focus",
  },
};

export function NewCampaignForm() {
  const router = useRouter();
  const { locale, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [rawBriefJp, setRawBriefJp] = useState("");
  const [campaignGoal, setCampaignGoal] = useState("");
  const [targetUrl, setTargetUrl] = useState("https://alt-design-office.tech");
  const [enableUtm, setEnableUtm] = useState(true);
  const [fitMode, setFitMode] = useState<FitMode>("smart_crop");
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>("auto");
  const [tone4E, setTone4E] = useState<Tone4EMode | "">("");
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<CampaignTemplateId | null>(null);
  const [enabledPlatforms, setEnabledPlatforms] = useState<Platform[]>([
    ...PLATFORMS,
  ]);
  const [platformAngles, setPlatformAngles] = useState<Record<Platform, string>>({
    linkedin: "",
    x: "",
    facebook: "",
    instagram: "",
  });
  const [anglesOpen, setAnglesOpen] = useState(false);
  const [captionMode, setCaptionMode] = useState<"ai" | "manual">("ai");
  const [manualHashtags, setManualHashtags] = useState("");
  const [previews, setPreviews] = useState<LocalPreview[]>([]);
  const previewsRef = useRef<LocalPreview[]>([]);
  const [importUrl, setImportUrl] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefilledRef = useRef(false);

  useEffect(() => {
    previewsRef.current = previews;
  }, [previews]);

  useEffect(() => {
    if (prefilledRef.current) return;
    prefilledRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const paramTitle = params.get("title")?.trim() ?? "";
    const paramBrief = params.get("brief")?.trim() ?? "";
    const paramGoal = params.get("goal")?.trim() ?? "";
    const paramTone4E = params.get("tone4E")?.trim().toLowerCase() ?? "";
    const paramTemplate = params.get("template")?.trim() ?? "";

    const validTone4E = (TONE_4E_MODES as readonly string[]).includes(
      paramTone4E
    )
      ? (paramTone4E as Tone4EMode)
      : null;

    const matchedTemplate = paramTemplate
      ? CAMPAIGN_TEMPLATES.find((tpl) => tpl.id === paramTemplate) ?? null
      : null;

    if (
      !paramTitle &&
      !paramBrief &&
      !paramGoal &&
      !validTone4E &&
      !matchedTemplate
    ) {
      return;
    }

    const useEn = locale === "en";

    Promise.resolve().then(() => {
      if (matchedTemplate) {
        setSelectedTemplateId(matchedTemplate.id);
        setFitMode(matchedTemplate.defaultFitMode);
        setPlatformAngles({
          linkedin: useEn
            ? matchedTemplate.platformAngles.linkedin.en
            : matchedTemplate.platformAngles.linkedin.ja,
          x: useEn
            ? matchedTemplate.platformAngles.x.en
            : matchedTemplate.platformAngles.x.ja,
          facebook: useEn
            ? matchedTemplate.platformAngles.facebook.en
            : matchedTemplate.platformAngles.facebook.ja,
          instagram: useEn
            ? matchedTemplate.platformAngles.instagram.en
            : matchedTemplate.platformAngles.instagram.ja,
        });
        setAnglesOpen(true);
        setCampaignGoal(
          paramGoal ||
            (useEn
              ? matchedTemplate.defaultGoalEn
              : matchedTemplate.defaultGoalJa)
        );
        setRawBriefJp(
          paramBrief ||
            (useEn
              ? matchedTemplate.briefOutlineEn
              : matchedTemplate.briefOutlineJa)
        );
      } else {
        if (paramGoal) setCampaignGoal(paramGoal);
        if (paramBrief) setRawBriefJp(paramBrief);
      }

      if (paramTitle) setTitle(paramTitle);
      if (validTone4E) setTone4E(validTone4E);
    });
  }, [locale]);

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  function resetForm() {
    previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    previewsRef.current = [];
    setTitle("");
    setRawBriefJp("");
    setCampaignGoal("");
    setTargetUrl("https://alt-design-office.tech");
    setEnableUtm(true);
    setFitMode("smart_crop");
    setOutputLanguage("auto");
    setTone4E("");
    setSelectedTemplateId(null);
    setEnabledPlatforms([...PLATFORMS]);
    setPlatformAngles({ linkedin: "", x: "", facebook: "", instagram: "" });
    setAnglesOpen(false);
    setCaptionMode("ai");
    setManualHashtags("");
    setPreviews([]);
    setImportUrl("");
    setImportingUrl(false);
    setImportNotice(null);
    setError(null);
    setSubmitting(false);
  }

  async function handleFetchFromUrl() {
    const trimmed = importUrl.trim();
    if (!trimmed) {
      setImportNotice({
        kind: "error",
        text: t("URLを入力してください。", "Please enter a URL to import."),
      });
      return;
    }

    setImportNotice(null);
    setImportingUrl(true);
    try {
      const res = await fetch("/api/campaigns/from-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: trimmed,
          language: outputLanguage,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        data?: {
          title?: string;
          rawBriefJp?: string;
          campaignGoal?: string;
          targetUrl?: string;
          tone4E?: string;
          aiSource?: "claude" | "local";
        };
      };

      if (!res.ok || !json.data) {
        setImportNotice({
          kind: "error",
          text:
            json.error ??
            t(
              "URLからの取得に失敗しました。",
              "Failed to extract brief from URL."
            ),
        });
        return;
      }

      const d = json.data;
      if (d.title) setTitle(d.title);
      if (d.rawBriefJp) setRawBriefJp(d.rawBriefJp);
      if (typeof d.campaignGoal === "string" && d.campaignGoal.trim()) {
        setCampaignGoal(d.campaignGoal);
      }
      if (d.targetUrl) setTargetUrl(d.targetUrl);
      if (
        d.tone4E &&
        (TONE_4E_MODES as readonly string[]).includes(d.tone4E)
      ) {
        setTone4E(d.tone4E as Tone4EMode);
      }

      setImportNotice({
        kind: "success",
        text:
          d.aiSource === "claude"
            ? t(
                "AIでブリーフを要約・自動入力しました。",
                "Brief distilled with AI and populated below."
              )
            : t(
                "ページ情報を取得して自動入力しました。",
                "Page content extracted and populated below."
              ),
      });
    } catch {
      setImportNotice({
        kind: "error",
        text: t(
          "ネットワークエラーが発生しました。",
          "Network error while fetching URL."
        ),
      });
    } finally {
      setImportingUrl(false);
    }
  }

  function handleAddFiles(fileList: FileList | null) {
    if (!fileList) return;
    const incoming = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (incoming.length === 0) return;

    const firstVideo = incoming.find((f) => f.type.startsWith("video/"));
    if (firstVideo) {
      previewsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
      const next = [{ file: firstVideo, url: URL.createObjectURL(firstVideo) }];
      setPreviews(next);
      return;
    }

    setPreviews((prev) => {
      const base = prev.some((p) => p.file.type.startsWith("video/")) ? [] : prev;
      if (base.length === 0 && prev.length > 0) {
        prev.forEach((p) => URL.revokeObjectURL(p.url));
      }
      const remaining = Math.max(0, 10 - base.length);
      const next = incoming.slice(0, remaining).map((file) => ({
        file,
        url: URL.createObjectURL(file),
      }));
      return [...base, ...next];
    });
  }

  function removeFile(index: number) {
    setPreviews((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== index);
    });
  }

  function moveFile(index: number, direction: -1 | 1) {
    setPreviews((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, item);
      return copy;
    });
  }

  function isTemplateOutline(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;
    return CAMPAIGN_TEMPLATES.some(
      (tpl) =>
        tpl.briefOutlineJa.trim() === trimmed ||
        tpl.briefOutlineEn.trim() === trimmed
    );
  }

  function clearTemplateSelection() {
    setSelectedTemplateId(null);
    if (isTemplateOutline(rawBriefJp)) {
      setRawBriefJp("");
    }
  }

  function applyTemplate(template: CampaignTemplate) {
    if (selectedTemplateId === template.id) {
      clearTemplateSelection();
      return;
    }
    setSelectedTemplateId(template.id);
    setCampaignGoal(
      locale === "en" ? template.defaultGoalEn : template.defaultGoalJa
    );
    setFitMode(template.defaultFitMode);
    setPlatformAngles({
      linkedin:
        locale === "en"
          ? template.platformAngles.linkedin.en
          : template.platformAngles.linkedin.ja,
      x:
        locale === "en"
          ? template.platformAngles.x.en
          : template.platformAngles.x.ja,
      facebook:
        locale === "en"
          ? template.platformAngles.facebook.en
          : template.platformAngles.facebook.ja,
      instagram:
        locale === "en"
          ? template.platformAngles.instagram.en
          : template.platformAngles.instagram.ja,
    });
    setAnglesOpen(true);
    if (!rawBriefJp.trim() || isTemplateOutline(rawBriefJp)) {
      setRawBriefJp(
        locale === "en" ? template.briefOutlineEn : template.briefOutlineJa
      );
    }
  }

  function togglePlatform(platform: Platform) {
    setEnabledPlatforms((prev) => {
      if (prev.includes(platform)) {
        if (prev.length === 1) return prev;
        return prev.filter((p) => p !== platform);
      }
      return [...prev, platform];
    });
  }

  function fillSampleBrief() {
    if (locale === "en") {
      setTitle("SaaS Admin Dashboard Redesign Case Study");
      setCampaignGoal("Generate inquiries & showcase design expertise");
      setTargetUrl("https://alt-design-office.tech/works/saas-redesign");
      setRawBriefJp(
        "We redesigned the admin UI for a B2B SaaS product. By reorganizing the navigation hierarchy and spacing system, we reduced core task completion steps by ~40% while balancing visual polish and usability."
      );
      return;
    }
    setTitle("SaaS管理画面リニューアル制作実績");
    setCampaignGoal("問い合わせ獲得・デザイン実績の認知向上");
    setTargetUrl("https://alt-design-office.tech/works/saas-redesign");
    setRawBriefJp(
      "BtoB向けSaaSの管理画面UIを全面リニューアルしました。情報量が多く操作に迷いやすいという課題に対し、ナビゲーション階層と余白設計を整理し、主要タスクの完了ステップを約40%削減。美しさと実用性を両立したデザインプロセスをご紹介します。"
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !rawBriefJp.trim()) {
      setError(
        t(
          "タイトルとブリーフを入力してください。",
          "Please enter a title and content brief."
        )
      );
      return;
    }
    if (previews.length === 0) {
      setError(
        t(
          "画像または動画をアップロードしてください。",
          "Please upload an image or video."
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("rawBriefJp", rawBriefJp.trim());
      formData.append("campaignGoal", campaignGoal.trim());
      formData.append("targetUrl", targetUrl.trim());
      formData.append("enableUtm", enableUtm ? "true" : "false");
      formData.append("fitMode", fitMode);
      formData.append("outputLanguage", outputLanguage);
      if (tone4E) {
        formData.append("tone4E", tone4E);
      }
      formData.append("enabledPlatforms", JSON.stringify(enabledPlatforms));
      formData.append("captionMode", captionMode);
      if (captionMode === "manual" && manualHashtags.trim()) {
        formData.append("manualHashtags", manualHashtags.trim());
      }
      const trimmedAngles = Object.fromEntries(
        Object.entries(platformAngles)
          .map(([k, v]) => [k, v.trim()])
          .filter(([, v]) => Boolean(v))
      );
      if (Object.keys(trimmedAngles).length > 0) {
        formData.append("platformAngles", JSON.stringify(trimmedAngles));
      }

      for (const item of previews) {
        formData.append("files", item.file);
      }

      const res = await fetch("/api/campaigns", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "キャンペーンの作成に失敗しました。");
        setSubmitting(false);
        return;
      }

      const campaignId = json.data.campaign.id;
      resetForm();
      router.push(`/campaigns/${campaignId}`);
      router.refresh();
    } catch {
      setError("ネットワークエラーが発生しました。");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-6">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t("Dashboard に戻る", "Back to Dashboard")}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {t("New Campaign", "New Campaign")}
          </h1>
          <p className="text-sm text-zinc-600">
            {t(
              "日本語のブリーフと画像・動画素材を登録すると、4SNS分の文章とリサイズ済みメディアを自動生成します。",
              "Add your brief and media assets to automatically generate copy and resized outputs for all 4 platforms."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={fillSampleBrief}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {t("サンプルブリーフを入力", "Fill Sample Brief")}
        </button>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Brief Form */}
        <div className="lg:col-span-2 space-y-6">
          {/* Content Pillar / Template Selector */}
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-base font-semibold text-zinc-900">
                <LayoutTemplate className="w-4 h-4 text-zinc-700" />
                {t(
                  "Content Pillar / テンプレート（任意）",
                  "Content Pillar / Template (Optional)"
                )}
              </h2>
              {selectedTemplateId && (
                <button
                  type="button"
                  onClick={clearTemplateSelection}
                  className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  {t("選択解除", "Clear")}
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              {t(
                "選ぶと、共通のMood & Toneを保ったまま4SNS別の切り口・ゴール・Fit Modeを自動入力します。",
                "Pick a pillar to auto-fill distinct angles for all 4 platforms, goal, and fit mode."
              )}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CAMPAIGN_TEMPLATES.map((tpl) => {
                const active = selectedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors cursor-pointer",
                      active
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50"
                    )}
                  >
                    <div className="text-xs font-semibold">
                      {locale === "en" ? tpl.titleEn : tpl.titleJa}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] mt-0.5 leading-snug",
                        active ? "text-zinc-300" : "text-zinc-500"
                      )}
                    >
                      {locale === "en" ? tpl.descEn : tpl.descJa}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-900">
                {t("1. Content Brief / Caption", "1. Content Brief / Caption")}
              </h2>
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCaptionMode("ai")}
                  className={cn(
                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer",
                    captionMode === "ai"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  {t("AIで生成", "AI Generate from Brief")}
                </button>
                <button
                  type="button"
                  onClick={() => setCaptionMode("manual")}
                  className={cn(
                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer",
                    captionMode === "manual"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  {t("自分で書く (AIなし)", "Write Caption Manually")}
                </button>
              </div>
            </div>

            {captionMode === "manual" && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                {t(
                  "手動モード：入力したキャプションをそのまま全SNSへ設定します（AI生成・Vision解析をスキップ / 0トークン）。",
                  "Manual mode: Your exact caption is saved as-is without calling AI copy or vision (0 AI tokens)."
                )}
              </div>
            )}

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                <Link2 className="w-3.5 h-3.5 text-zinc-500" />
                <span>
                  {t("URLから自動入力", "Import from URL")}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://example.com/blog/article"
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
                <button
                  type="button"
                  onClick={handleFetchFromUrl}
                  disabled={importingUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-900 bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
                >
                  {importingUrl ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {t("取得中...", "Fetching...")}
                    </>
                  ) : (
                    t("Fetch Brief", "Fetch Brief")
                  )}
                </button>
              </div>
              {importNotice && (
                <p
                  className={cn(
                    "text-[11px]",
                    importNotice.kind === "error"
                      ? "text-red-600"
                      : "text-emerald-700"
                  )}
                >
                  {importNotice.text}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t("キャンペーンタイトル *", "Campaign Title *")}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t(
                  "例: SaaS管理画面リニューアル制作実績",
                  "e.g. SaaS Admin Dashboard Redesign"
                )}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {captionMode === "manual"
                  ? t("投稿キャプション（そのまま使用） *", "Post Caption (used as-is) *")
                  : t("元ブリーフ・伝えたい内容（日本語） *", "Raw Brief / Key Message *")}
              </label>
              <textarea
                rows={5}
                value={rawBriefJp}
                onChange={(e) => setRawBriefJp(e.target.value)}
                placeholder={
                  captionMode === "manual"
                    ? t(
                        "投稿したい文章をそのまま入力してください...",
                        "Type the exact caption you want to post..."
                      )
                    : t(
                        "プロジェクトの背景、工夫したポイント、読者に伝えたい価値などを自由に入力してください...",
                        "Share the background, highlights, and key message you want to communicate..."
                      )
                }
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
              />
            </div>

            {captionMode === "manual" && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("ハッシュタグ（任意 / スペースまたはカンマ区切り）", "Hashtags (Optional, space or comma separated)")}
                </label>
                <input
                  type="text"
                  value={manualHashtags}
                  onChange={(e) => setManualHashtags(e.target.value)}
                  placeholder="#altdesignoffice #UIUX #WebDesign"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("目的 / ゴール（任意）", "Goal / Objective (Optional)")}
                </label>
                <input
                  type="text"
                  value={campaignGoal}
                  onChange={(e) => setCampaignGoal(e.target.value)}
                  placeholder={t(
                    "例: 実績紹介・お問い合わせ獲得",
                    "e.g. Showcase work & drive inquiries"
                  )}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("リンク先URL（任意）", "Target URL (Optional)")}
                </label>
                <input
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://alt-design-office.tech/..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
                />
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enableUtm}
                    onChange={(e) => setEnableUtm(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900"
                  />
                  <span>Auto-attach GA4 UTM tags (LI / X / FB)</span>
                </label>
                {enableUtm && targetUrl.trim() && (
                  <p className="mt-1 truncate font-mono text-[10px] text-zinc-400">
                    {buildUtmUrl(targetUrl.trim(), {
                      platform: "linkedin",
                      campaignTitle: title,
                    })}
                  </p>
                )}
              </div>
            </div>

            {captionMode === "ai" && (
              <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t("生成する投稿の言語（Output Language）", "Output Post Language")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {OUTPUT_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setOutputLanguage(lang)}
                    className={cn(
                      "px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                      outputLanguage === lang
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

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                {t(
                  "4E コンテンツ意図 / Mood（任意）",
                  "4E Mood / Intent (Optional)"
                )}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TONE_4E_OPTIONS.map((opt) => {
                  const active = tone4E === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTone4E(active ? "" : opt.id)}
                      className={cn(
                        "px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      )}
                    >
                      {locale === "en" ? opt.labelEn : opt.labelJa}
                    </button>
                  );
                })}
              </div>
            </div>
              </>
            )}
          </section>

          {/* Media Upload */}
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  2. Media Assets（画像最大10枚 / 動画1本）
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  1枚でSingle、2枚以上でCarousel、動画（MP4 / MOV / WebM ≤ 50MB）は各SNS比率のReels/動画に変換します。
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500">
                {previews.length} / 10
              </span>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleAddFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border-2 border-dashed border-zinc-300 hover:border-zinc-500 bg-zinc-50/70 p-8 text-center cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/quicktime,video/webm"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <ImagePlus className="w-7 h-7 text-zinc-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-zinc-800">
                クリックまたはドラッグ＆ドロップで画像 / 動画を追加
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                PNG / JPG / WebP または MP4 / MOV / WebM（最大50MB）
              </p>
            </div>

            {previews.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
                {previews.map((item, idx) => (
                  <div
                    key={item.url}
                    className="group relative rounded-lg border border-zinc-200 overflow-hidden bg-zinc-100"
                  >
                    {item.file.type.startsWith("video/") ? (
                      <video
                        src={item.url}
                        controls
                        muted
                        playsInline
                        className="w-full h-36 object-cover bg-black"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.url}
                        alt={item.file.name}
                        className="w-full h-28 object-cover"
                      />
                    )}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-mono">
                      {item.file.type.startsWith("video/")
                        ? "VIDEO / REELS"
                        : `#${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-zinc-900/75 text-white hover:bg-red-600 cursor-pointer"
                      aria-label="Remove image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="flex items-center justify-between px-2 py-1 bg-white border-t border-zinc-200 text-[10px] text-zinc-500">
                      <span className="truncate max-w-[70%]">
                        {item.file.name}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveFile(idx, -1)}
                          disabled={idx === 0}
                          className="p-0.5 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveFile(idx, 1)}
                          disabled={idx === previews.length - 1}
                          className="p-0.5 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Platform & Resize Settings */}
        <div className="space-y-6">
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              3. Target Platforms
            </h2>
            <div className="space-y-2">
              {PLATFORMS.map((platform) => {
                const spec = PLATFORM_SPECS[platform];
                const checked = enabledPlatforms.includes(platform);
                const activeStyle = PLATFORM_ACTIVE_STYLES[platform];
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => togglePlatform(platform)}
                    className={cn(
                      "w-full flex items-center justify-between p-3 rounded-lg border text-left transition-colors cursor-pointer",
                      checked
                        ? activeStyle.card
                        : "border-zinc-200 bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70"
                    )}
                  >
                    <div>
                      <div className="text-sm font-medium">{spec.label}</div>
                      <div
                        className={cn(
                          "text-[11px]",
                          checked ? activeStyle.subtext : "text-zinc-400"
                        )}
                      >
                        {spec.defaultAspectRatio} / 最大 {spec.maxImages} 枚
                      </div>
                    </div>
                    <span
                      className={cn(
                        "w-4 h-4 rounded-full border flex items-center justify-center text-[10px]",
                        checked
                          ? activeStyle.check
                          : "border-zinc-300 bg-white"
                      )}
                    >
                      {checked ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Optional Per-Platform Context / Angle Override */}
            <div className="pt-3 border-t border-zinc-100 space-y-2.5">
              <button
                type="button"
                onClick={() => setAnglesOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-zinc-700 hover:text-zinc-900 cursor-pointer"
              >
                <span>
                  {t(
                    "SNS別の切り口・Context指定（任意）",
                    "Per-Platform Context / Angle (Optional)"
                  )}
                </span>
                <span className="text-[11px] text-zinc-400">
                  {anglesOpen ? "▲" : "▼"}
                </span>
              </button>
              {anglesOpen && (
                <div className="space-y-2.5">
                  <p className="text-[11px] text-zinc-500">
                    {t(
                      "共通のMood & Toneを保ちつつ、各SNSで強調する切り口だけを変えられます。",
                      "Keep the same brand Mood & Tone while tailoring the angle for each platform."
                    )}
                  </p>
                  {enabledPlatforms.map((platform) => (
                    <div key={platform} className="space-y-1">
                      <label className="block text-[11px] font-medium text-zinc-700">
                        {PLATFORM_SPECS[platform].label}
                      </label>
                      <input
                        type="text"
                        value={platformAngles[platform]}
                        onChange={(e) =>
                          setPlatformAngles((prev) => ({
                            ...prev,
                            [platform]: e.target.value,
                          }))
                        }
                        placeholder={
                          locale === "en"
                            ? ANGLE_PLACEHOLDERS[platform].en
                            : ANGLE_PLACEHOLDERS[platform].ja
                        }
                        className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              4. Default Image Fit Mode
            </h2>
            <div className="space-y-2">
              {FIT_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFitMode(opt.value)}
                  className={cn(
                    "w-full p-3 rounded-lg border text-left transition-colors cursor-pointer",
                    fitMode === opt.value
                      ? "border-zinc-900 bg-zinc-50"
                      : "border-zinc-200 hover:bg-zinc-50/60"
                  )}
                >
                  <div className="text-xs font-semibold text-zinc-900">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {locale === "en" ? opt.descEn : opt.descJa}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t(
                  "画像解析・リサイズ・生成中...",
                  "Analyzing, resizing & generating..."
                )}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {captionMode === "manual"
                  ? t(
                      `${enabledPlatforms.length}プラットフォーム分を作成 (AIなし)`,
                      `Create for ${enabledPlatforms.length} Platform${enabledPlatforms.length === 1 ? "" : "s"} (No AI Copy)`
                    )
                  : t(
                      `${enabledPlatforms.length}プラットフォーム分の投稿を生成`,
                      `Generate for ${enabledPlatforms.length} Platform${enabledPlatforms.length === 1 ? "" : "s"}`
                    )}
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
