"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Save,
  Plus,
  X,
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  PLATFORMS,
  PLATFORM_SPECS,
  type BrandGuidelines,
  type Platform,
} from "@/types/domain";
import { DEFAULT_BRAND_GUIDELINES } from "@/lib/brand-defaults";
import { countXWeightedChars, findNgWords, X_MAX_WEIGHT } from "@/lib/x-text";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

const LOCAL_STORAGE_KEY = "alt-content-hub:brand-guidelines:v1";

interface SaveNotice {
  type: "success" | "info" | "error";
  message: string;
}

export function BrandVoiceEditor() {
  const { t } = useLanguage();
  const [guidelines, setGuidelines] = useState<BrandGuidelines>(
    DEFAULT_BRAND_GUIDELINES
  );
  const [activePlatform, setActivePlatform] = useState<Platform>("linkedin");
  const [dataSource, setDataSource] = useState<"supabase" | "fallback">(
    "fallback"
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<SaveNotice | null>(null);

  const [newNgWord, setNewNgWord] = useState("");
  const [newHashtag, setNewHashtag] = useState("");
  const [newExample, setNewExample] = useState("");

  // Live Japanese Copy Tester state
  const [testCopy, setTestCopy] = useState(
    "新しいUIデザインの制作実績を公開しました！余白と情報設計を整えることで、迷いのない体験に。\nhttps://alt-design-office.tech #UIUX"
  );

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const res = await fetch("/api/brand-guidelines", { cache: "no-store" });
        const json = await res.json();

        if (!active) return;

        if (res.ok && json.data) {
          if (json.source === "fallback") {
            const cached = window.localStorage.getItem(LOCAL_STORAGE_KEY);
            if (cached) {
              try {
                setGuidelines(JSON.parse(cached) as BrandGuidelines);
                setDataSource("fallback");
                return;
              } catch {
                // ignore invalid cache
              }
            }
          }
          setGuidelines(json.data as BrandGuidelines);
          setDataSource(json.source === "supabase" ? "supabase" : "fallback");
        }
      } catch {
        if (!active) return;
        setNotice({
          type: "error",
          message: "ガイドラインの読み込みに失敗しました。デフォルト値を表示します。",
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const currentRule = guidelines.platformRules[activePlatform];

  const xWeight = useMemo(() => countXWeightedChars(testCopy), [testCopy]);
  const matchedNgWords = useMemo(
    () => findNgWords(testCopy, guidelines.ngWords),
    [testCopy, guidelines.ngWords]
  );
  const isXOverLimit = xWeight > X_MAX_WEIGHT;

  async function handleSave() {
    setSaving(true);
    setNotice(null);

    try {
      const res = await fetch("/api/brand-guidelines", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(guidelines),
      });
      const json = await res.json();

      if (!res.ok) {
        setNotice({
          type: "error",
          message: json.error ?? "保存に失敗しました。入力内容を確認してください。",
        });
        return;
      }

      const saved = json.data as BrandGuidelines;
      setGuidelines(saved);

      if (json.source === "supabase") {
        setDataSource("supabase");
        setNotice({
          type: "success",
          message: "Supabaseにブランドガイドラインを保存しました。",
        });
      } else {
        setDataSource("fallback");
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(saved));
        setNotice({
          type: "info",
          message:
            "Supabase未接続のため、バリデーション通過後にブラウザのLocal Storageへ一時保存しました。",
        });
      }
    } catch {
      setNotice({
        type: "error",
        message: "ネットワークエラーにより保存できませんでした。",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleResetDefaults() {
    setGuidelines(DEFAULT_BRAND_GUIDELINES);
    setNotice({
      type: "info",
      message: "デフォルト設定に戻しました。「変更を保存」を押すと反映されます。",
    });
  }

  function addNgWord() {
    const trimmed = newNgWord.trim();
    if (!trimmed) return;
    if (guidelines.ngWords.includes(trimmed)) {
      setNewNgWord("");
      return;
    }
    setGuidelines((prev) => ({
      ...prev,
      ngWords: [...prev.ngWords, trimmed],
    }));
    setNewNgWord("");
  }

  function removeNgWord(word: string) {
    setGuidelines((prev) => ({
      ...prev,
      ngWords: prev.ngWords.filter((w) => w !== word),
    }));
  }

  function updatePlatformRule<K extends keyof typeof currentRule>(
    key: K,
    value: (typeof currentRule)[K]
  ) {
    setGuidelines((prev) => ({
      ...prev,
      platformRules: {
        ...prev.platformRules,
        [activePlatform]: {
          ...prev.platformRules[activePlatform],
          [key]: value,
        },
      },
    }));
  }

  function addHashtag() {
    const raw = newHashtag.trim();
    if (!raw) return;
    const tag = raw.startsWith("#") ? raw : `#${raw}`;
    if (currentRule.defaultHashtags.includes(tag)) {
      setNewHashtag("");
      return;
    }
    updatePlatformRule("defaultHashtags", [...currentRule.defaultHashtags, tag]);
    setNewHashtag("");
  }

  function removeHashtag(tag: string) {
    updatePlatformRule(
      "defaultHashtags",
      currentRule.defaultHashtags.filter((t) => t !== tag)
    );
  }

  function addExamplePost() {
    const trimmed = newExample.trim();
    if (!trimmed) return;
    updatePlatformRule("examplePosts", [...currentRule.examplePosts, trimmed]);
    setNewExample("");
  }

  function removeExamplePost(index: number) {
    updatePlatformRule(
      "examplePosts",
      currentRule.examplePosts.filter((_, i) => i !== index)
    );
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
        {t("ブランドガイドラインを読み込み中です...", "Loading brand guidelines...")}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              Brand Voice &amp; Guidelines
            </h1>
            <span
              className={cn(
                "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                dataSource === "supabase"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              )}
            >
              {dataSource === "supabase" ? "Supabase Sync" : "Local Fallback"}
            </span>
          </div>
          <p className="text-sm text-zinc-600">
            {t(
              "全プラットフォーム共通のブランド人格・NGワード・カラー、およびSNS別の敬語トーンとルールを管理します。",
              "Manage shared brand persona, NG words, brand colors, and platform-specific tone rules."
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {t("初期値に戻す", "Reset Defaults")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? t("保存中...", "Saving...") : t("変更を保存", "Save Changes")}
          </button>
        </div>
      </header>

      {dataSource === "fallback" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            {t(
              "現在Supabaseが未接続のため、デモ／フォールバックモードで動作しています。編集内容はAPIでZodバリデーション後にブラウザのLocal Storageへ保存されます。",
              "Supabase is not connected yet — running in demo/fallback mode. Changes are validated via API (Zod) and saved to browser Local Storage."
            )}
          </div>
        </div>
      )}

      {notice && (
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm",
            notice.type === "success" &&
              "border-emerald-200 bg-emerald-50 text-emerald-800",
            notice.type === "info" &&
              "border-sky-200 bg-sky-50 text-sky-900",
            notice.type === "error" &&
              "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {notice.type === "success" && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {notice.type === "info" && <Info className="w-4 h-4 shrink-0" />}
          {notice.type === "error" && <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="xl:col-span-2 space-y-6">
          {/* Core Brand Info */}
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                {t("Core Brand Identity（共通設定）", "Core Brand Identity")}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {t(
                  "AIが4プラットフォームへ展開する際の核となるブランド定義です。",
                  "Core brand definition used by AI when adapting copy for all 4 platforms."
                )}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("ブランド名", "Brand Name")}
                </label>
                <input
                  type="text"
                  value={guidelines.brandName}
                  onChange={(e) =>
                    setGuidelines((prev) => ({
                      ...prev,
                      brandName: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("ブランド説明（日本語）", "Brand Description")}
                </label>
                <textarea
                  rows={3}
                  value={guidelines.brandDescriptionJp}
                  onChange={(e) =>
                    setGuidelines((prev) => ({
                      ...prev,
                      brandDescriptionJp: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("コアトーン＆スタイル指針（日本語）", "Core Tone & Style Rules")}
                </label>
                <textarea
                  rows={3}
                  value={guidelines.coreToneRulesJp}
                  onChange={(e) =>
                    setGuidelines((prev) => ({
                      ...prev,
                      coreToneRulesJp: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
              </div>

              {/* Brand Colors for Solid Padding */}
              <div className="pt-2 border-t border-zinc-100">
                <label className="block text-xs font-medium text-zinc-700 mb-2">
                  {t("ブランドカラー（Solid Padding用）", "Brand Colors (for Solid Padding)")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={guidelines.brandColors.primary}
                      onChange={(e) =>
                        setGuidelines((prev) => ({
                          ...prev,
                          brandColors: {
                            ...prev.brandColors,
                            primary: e.target.value,
                          },
                        }))
                      }
                      className="w-10 h-10 rounded-lg border border-zinc-300 cursor-pointer p-0.5 bg-white"
                    />
                    <div className="flex-1">
                      <div className="text-[11px] text-zinc-500">Primary</div>
                      <input
                        type="text"
                        value={guidelines.brandColors.primary}
                        onChange={(e) =>
                          setGuidelines((prev) => ({
                            ...prev,
                            brandColors: {
                              ...prev.brandColors,
                              primary: e.target.value,
                            },
                          }))
                        }
                        className="w-full font-mono text-xs rounded-md border border-zinc-300 px-2.5 py-1.5"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={guidelines.brandColors.background}
                      onChange={(e) =>
                        setGuidelines((prev) => ({
                          ...prev,
                          brandColors: {
                            ...prev.brandColors,
                            background: e.target.value,
                          },
                        }))
                      }
                      className="w-10 h-10 rounded-lg border border-zinc-300 cursor-pointer p-0.5 bg-white"
                    />
                    <div className="flex-1">
                      <div className="text-[11px] text-zinc-500">
                        Padding Background
                      </div>
                      <input
                        type="text"
                        value={guidelines.brandColors.background}
                        onChange={(e) =>
                          setGuidelines((prev) => ({
                            ...prev,
                            brandColors: {
                              ...prev.brandColors,
                              background: e.target.value,
                            },
                          }))
                        }
                        className="w-full font-mono text-xs rounded-md border border-zinc-300 px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Per-Platform Rules */}
          <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div className="border-b border-zinc-200 px-6 pt-5 pb-0">
              <h2 className="text-base font-semibold text-zinc-900">
                Platform-Specific Tone Rules
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5 mb-4">
                {t(
                  "各SNSの敬語レベル・ハッシュタグ数・CTA・お手本投稿を設定します。",
                  "Configure tone/politeness level, hashtag counts, CTA rules, and example posts per platform."
                )}
              </p>

              <div className="flex flex-wrap gap-1">
                {PLATFORMS.map((platform) => {
                  const spec = PLATFORM_SPECS[platform];
                  const isActive = activePlatform === platform;
                  return (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => setActivePlatform(platform)}
                      className={cn(
                        "px-4 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-colors cursor-pointer",
                        isActive
                          ? "border-zinc-900 text-zinc-900 bg-zinc-50"
                          : "border-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50/50"
                      )}
                    >
                      {spec.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    {t("敬語レベル / Politeness", "Politeness / Tone Level")}
                  </label>
                  <input
                    type="text"
                    value={currentRule.politenessLevel}
                    onChange={(e) =>
                      updatePlatformRule("politenessLevel", e.target.value)
                    }
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    {t("ハッシュタグ数目安 (Min – Max)", "Hashtag Count (Min – Max)")}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={currentRule.hashtagMin}
                      onChange={(e) =>
                        updatePlatformRule(
                          "hashtagMin",
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-24 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                    <span className="text-zinc-400 text-sm">〜</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={currentRule.hashtagMax}
                      onChange={(e) =>
                        updatePlatformRule(
                          "hashtagMax",
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-24 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                    <span className="text-xs text-zinc-500">{t("個", "tags")}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("トーン＆構成の指示（AIプロンプトへ反映）", "Tone & Structure Instructions (AI Prompt)")}
                </label>
                <textarea
                  rows={3}
                  value={currentRule.toneInstructionsJp}
                  onChange={(e) =>
                    updatePlatformRule("toneInstructionsJp", e.target.value)
                  }
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("CTAルール", "CTA Rule")}
                </label>
                <input
                  type="text"
                  value={currentRule.ctaRuleJp}
                  onChange={(e) =>
                    updatePlatformRule("ctaRuleJp", e.target.value)
                  }
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                />
              </div>

              {/* Default Hashtags */}
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("デフォルト・ハッシュタグ", "Default Hashtags")}
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {currentRule.defaultHashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-1 text-xs text-zinc-800"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeHashtag(tag)}
                        className="text-zinc-400 hover:text-zinc-800 cursor-pointer"
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHashtag}
                    onChange={(e) => setNewHashtag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addHashtag();
                      }
                    }}
                    placeholder={t("#UIUX など入力して追加", "e.g. #UIUX then Add")}
                    className="flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addHashtag}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t("追加", "Add")}
                  </button>
                </div>
              </div>

              {/* Few-shot examples */}
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {t("お手本投稿（Few-shot Examples）", "Example Posts (Few-shot Examples)")}
                </label>
                <div className="space-y-2.5 mb-3">
                  {currentRule.examplePosts.map((example, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-lg border border-zinc-200 bg-zinc-50 p-3 pr-9 text-xs leading-relaxed text-zinc-700 whitespace-pre-wrap"
                    >
                      {example}
                      <button
                        type="button"
                        onClick={() => removeExamplePost(idx)}
                        className="absolute top-2.5 right-2.5 text-zinc-400 hover:text-zinc-800 cursor-pointer"
                        aria-label="Remove example"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={newExample}
                    onChange={(e) => setNewExample(e.target.value)}
                    placeholder={t(
                      "チームが好む投稿例を追加するとAIがトーンを合わせやすくなります",
                      "Add example posts your team likes so AI can match your voice"
                    )}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs leading-relaxed"
                  />
                  <button
                    type="button"
                    onClick={addExamplePost}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t("お手本を追加", "Add Example")}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Sticky Column: NG Words + Live Tester */}
        <div className="space-y-6">
          {/* NG Words Manager */}
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                {t("NG Words（禁止表現）", "NG Words (Restricted Terms)")}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {t(
                  "ブランドイメージに合わない表現を登録すると、レビュー時に自動検知します。",
                  "Words added here will be automatically flagged during review."
                )}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {guidelines.ngWords.map((word) => (
                <span
                  key={word}
                  className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700"
                >
                  {word}
                  <button
                    type="button"
                    onClick={() => removeNgWord(word)}
                    className="text-red-400 hover:text-red-700 cursor-pointer"
                    aria-label={`Remove ${word}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {guidelines.ngWords.length === 0 && (
                <span className="text-xs text-zinc-400">
                  {t("登録されたNGワードはありません。", "No NG words registered.")}
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newNgWord}
                onChange={(e) => setNewNgWord(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addNgWord();
                  }
                }}
                placeholder={t("例: 業界No.1", "e.g. #1 in the industry")}
                className="flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={addNgWord}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t("追加", "Add")}
              </button>
            </div>
          </section>

          {/* Live Japanese Copy Tester */}
          <section className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4 sticky top-6">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-zinc-700" />
              <h2 className="text-base font-semibold text-zinc-900">
                {t("Live Japanese Copy Tester", "Live Copy Tester")}
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              {t(
                "Xの全角2ウェイト計算（URLは23固定）とNGワード検知をリアルタイムで試せます。",
                "Test X weighted character counting (URL=23, full-width=2) and NG word detection in real time."
              )}
            </p>

            <textarea
              rows={5}
              value={testCopy}
              onChange={(e) => setTestCopy(e.target.value)}
              placeholder={t(
                "テストしたい投稿文を入力...",
                "Type sample post copy to test..."
              )}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
            />

            {/* X Weighted Char Meter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">
                  X Weighted Characters
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold",
                    isXOverLimit ? "text-red-600" : "text-zinc-900"
                  )}
                >
                  {xWeight} / {X_MAX_WEIGHT}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    isXOverLimit
                      ? "bg-red-500"
                      : xWeight > 240
                        ? "bg-amber-500"
                        : "bg-zinc-900"
                  )}
                  style={{
                    width: `${Math.min(100, (xWeight / X_MAX_WEIGHT) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-zinc-500">
                {t(
                  `全角目安: 約 ${Math.floor(xWeight / 2)} / 140 文字`,
                  `Approx. ${Math.floor(xWeight / 2)} / 140 full-width chars`
                )}
                {isXOverLimit && (
                  <span className="text-red-600 font-medium ml-1">
                    {t("（上限を超過しています）", "(Over limit)")}
                  </span>
                )}
              </p>
            </div>

            {/* NG Words Result */}
            <div className="pt-3 border-t border-zinc-100">
              {matchedNgWords.length > 0 ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-red-800">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t("NGワードを検知しました", "NG words detected")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {matchedNgWords.map((w) => (
                      <span
                        key={w}
                        className="px-2 py-0.5 rounded-full bg-white border border-red-200 text-[11px] font-medium text-red-700"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t("NGワードは検出されませんでした", "No NG words detected")}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
