"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Clock,
  Loader2,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";
import type { WeeklyPlanIdea } from "@/app/api/campaigns/weekly-plan/route";
import type { Tone4EMode } from "@/lib/japanese-marketing";

const TONE_4E_BADGE_STYLES: Record<
  Tone4EMode,
  { bg: string; text: string; border: string; labelJa: string; labelEn: string }
> = {
  educate: {
    bg: "bg-sky-50",
    text: "text-sky-700",
    border: "border-sky-200",
    labelJa: "学び・Educate",
    labelEn: "Educate",
  },
  entertain: {
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    labelJa: "共感・Entertain",
    labelEn: "Entertain",
  },
  empower: {
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    labelJa: "課題解決・Empower",
    labelEn: "Empower",
  },
  engage: {
    bg: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-200",
    labelJa: "対話・Engage",
    labelEn: "Engage",
  },
};

function buildCampaignHref(idea: WeeklyPlanIdea): string {
  const params = new URLSearchParams({
    title: idea.title,
    brief: idea.brief,
    goal: idea.goal,
    tone4E: idea.tone4E,
    template: idea.templateId,
  });
  return `/campaigns/new?${params.toString()}`;
}

export function WeeklyPlannerPanel() {
  const { t, locale } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [focus, setFocus] = useState("");
  const [ideas, setIdeas] = useState<WeeklyPlanIdea[]>([]);
  const [aiSource, setAiSource] = useState<"claude" | "local" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/campaigns/weekly-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          focus: focus.trim() || undefined,
          count: 4,
        }),
      });

      const json = (await res.json()) as {
        data?: { ideas?: WeeklyPlanIdea[]; aiSource?: "claude" | "local" };
        error?: string;
      };

      if (!res.ok || !json.data?.ideas) {
        setError(
          json.error ??
            t("週間プランの生成に失敗しました。", "Failed to generate weekly plan.")
        );
        return;
      }

      setIdeas(json.data.ideas);
      setAiSource(json.data.aiSource ?? "local");
    } catch {
      setError(
        t(
          "通信エラーが発生しました。もう一度お試しください。",
          "Network error. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-zinc-50/70 transition-colors cursor-pointer"
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-900">
              AI Weekly Content Planner
            </h2>
            {aiSource && (
              <span
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-medium border",
                  aiSource === "claude"
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                    : "bg-zinc-100 text-zinc-600 border-zinc-200"
                )}
              >
                {aiSource === "claude" ? "Claude AI" : "Local Template"}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500">
            {t(
              "公開可ナレッジと直近キャンペーンをもとに、4Eバランス重視の週間投稿案を自動提案します。",
              "Generate a balanced weekly 4E content plan grounded in approved knowledge."
            )}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-zinc-500 shrink-0 transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>

      {expanded && (
        <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-4">
          <form
            onSubmit={handleGenerate}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full"
          >
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder={t(
                "例: SaaS UI改善, デザインTips...",
                "e.g. SaaS UI redesign, design tips..."
              )}
              maxLength={120}
              className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer shrink-0 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {t("プラン生成", "Generate Plan")}
            </button>
          </form>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {ideas.length === 0 && !loading && !error && (
        <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-4 py-6 text-center text-xs text-zinc-500">
          {t(
            "テーマを入力（任意）して「プラン生成」を押すと、今週おすすめの4投稿が表示されます。",
            "Enter an optional focus topic and click Generate Plan to get 4 balanced post ideas for the week."
          )}
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-zinc-100 bg-zinc-50 p-4 space-y-2.5 animate-pulse"
            >
              <div className="flex gap-2">
                <div className="h-5 w-14 rounded bg-zinc-200" />
                <div className="h-5 w-20 rounded bg-zinc-200" />
                <div className="h-5 w-20 rounded bg-zinc-200" />
              </div>
              <div className="h-4 w-3/4 rounded bg-zinc-200" />
              <div className="h-3 w-full rounded bg-zinc-200" />
              <div className="h-3 w-2/3 rounded bg-zinc-200" />
            </div>
          ))}
        </div>
      )}

      {!loading && ideas.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ideas.map((idea, idx) => {
            const toneStyle = TONE_4E_BADGE_STYLES[idea.tone4E];
            return (
              <div
                key={`${idea.day}-${idx}`}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-zinc-50/40 p-4 space-y-3 hover:border-zinc-300 hover:bg-white transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                      <CalendarDays className="w-3 h-3 text-zinc-500" />
                      {idea.day}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-mono text-zinc-600">
                      <Clock className="w-3 h-3 text-zinc-400" />
                      {idea.recommendedJst}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium",
                        toneStyle.bg,
                        toneStyle.text,
                        toneStyle.border
                      )}
                    >
                      {locale === "ja" ? toneStyle.labelJa : toneStyle.labelEn}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-zinc-900 leading-snug">
                    {idea.title}
                  </h3>
                  <p className="text-xs text-zinc-600 leading-relaxed line-clamp-3">
                    {idea.brief}
                  </p>
                </div>

                <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500 truncate">
                    {idea.goal}
                  </span>
                  <Link
                    href={buildCampaignHref(idea)}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 shrink-0 transition-colors"
                  >
                    {t("キャンペーン作成", "Create Campaign")}
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </div>
      )}
    </section>
  );
}
