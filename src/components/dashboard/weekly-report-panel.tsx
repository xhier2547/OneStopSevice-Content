"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Lightbulb,
  Loader2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

interface WeeklyReportData {
  stats: {
    totalCampaigns: number;
    totalPublished: number;
    totalAttempts: number;
    successRate: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalImpressions: number;
  };
  headline: string;
  summary: string;
  highlights: string[];
  recommendations: string[];
  markdownReport: string;
  aiSource: "claude" | "local";
  generatedAt: string;
}

export function WeeklyReportPanel() {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<WeeklyReportData | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch("/api/analytics/weekly-report", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        setError(
          json.error ??
            t("レポートの生成に失敗しました。", "Failed to generate report.")
        );
        return;
      }
      setReport(json.data as WeeklyReportData);
    } catch {
      setError(
        t(
          "通信エラーが発生しました。再度お試しください。",
          "Network error occurred. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyMarkdown() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.markdownReport);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(
        t("コピーに失敗しました。", "Failed to copy Markdown to clipboard.")
      );
    }
  }

  function handleDownloadMarkdown() {
    if (!report) return;
    const dateStr = report.generatedAt.slice(0, 10);
    const blob = new Blob([report.markdownReport], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `weekly-executive-report-${dateStr}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-zinc-50/70 transition-colors cursor-pointer"
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-zinc-700 shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-900">
              AI Weekly Executive Report
            </h2>
          </div>
          <p className="text-xs text-zinc-500">
            {t(
              "公開ログとエンゲージメント指標から週次エグゼクティブレポートを生成します。",
              "Generate a structured weekly executive report from publish logs and synced metrics."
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
        <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-4 flex flex-col">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {loading
                ? t("生成中...", "Generating...")
                : t("レポート生成", "Generate Report")}
            </button>
          </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {!report && !loading && (
        <div className="flex-1 rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 p-6 flex flex-col items-center justify-center text-center gap-1.5">
          <FileText className="w-5 h-5 text-zinc-400" />
          <p className="text-xs font-medium text-zinc-700">
            {t("レポートはまだ生成されていません", "No report generated yet")}
          </p>
          <p className="text-[11px] text-zinc-500">
            {t(
              "「レポート生成」をクリックして最新の集計結果とMarkdownレポートを作成します。",
              'Click "Generate Report" to summarize your latest campaign performance and export Markdown.'
            )}
          </p>
        </div>
      )}

      {report && (
        <div className="space-y-4 flex-1 flex flex-col">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-md bg-white border border-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-600 uppercase tracking-wide">
                {report.aiSource === "claude" ? "Claude AI" : "Local Summary"}
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                {report.generatedAt.slice(0, 10)}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-zinc-900">
              {report.headline}
            </h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {report.summary}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              {t("ハイライト", "Highlights")}
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-700 list-disc pl-4">
              {report.highlights.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              {t("改善提案", "Recommendations")}
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-700 list-disc pl-4">
              {report.recommendations.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-auto pt-3 border-t border-zinc-100 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied
                ? t("コピー済み", "Copied")
                : t("Markdownをコピー", "Copy Markdown")}
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {t(".mdをダウンロード", "Download .md")}
            </button>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
