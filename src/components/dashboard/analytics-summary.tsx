"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/types/domain";
import type { PostMetricRecord } from "@/lib/analytics-store";
import type { PublishLogRecord } from "@/lib/publish-store";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

interface MetricsSummary {
  postCount: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalImpressions: number;
  totalClicks: number;
  totalEngagement: number;
  engagementRate: number | null;
}

const EMPTY_SUMMARY: MetricsSummary = {
  postCount: 0,
  totalLikes: 0,
  totalComments: 0,
  totalShares: 0,
  totalImpressions: 0,
  totalClicks: 0,
  totalEngagement: 0,
  engagementRate: null,
};

export function AnalyticsSummary({ logs }: { logs: PublishLogRecord[] }) {
  const { t } = useLanguage();
  const [metrics, setMetrics] = useState<PostMetricRecord[]>([]);
  const [summary, setSummary] = useState<MetricsSummary>(EMPTY_SUMMARY);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);
  const [learningId, setLearningId] = useState<string | null>(null);
  const [learnedIds, setLearnedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/analytics/sync", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = await res.json();
        if (!active) return;
        setMetrics(json.metrics ?? []);
        setSummary(json.summary ?? EMPTY_SUMMARY);
      } catch {
        // Ignore initial load errors silently
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  async function handleSyncLive() {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/analytics/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setSyncNotice({
          type: "error",
          text: json.error ?? t("同期に失敗しました。", "Sync failed."),
        });
        return;
      }
      setMetrics(json.metrics ?? []);
      setSummary(json.summary ?? EMPTY_SUMMARY);
      const syncedCount = Number(json.syncedCount ?? 0);
      const skippedCount = Number(json.skippedCount ?? 0);
      if (syncedCount === 0) {
        setSyncNotice({
          type: "info",
          text:
            skippedCount > 0
              ? t(
                  `Liveトークン未接続のため ${skippedCount} 件をスキップしました。`,
                  `Skipped ${skippedCount} post(s) — connect a live token first.`
                )
              : t(
                  "同期対象のLive公開投稿はまだありません。",
                  "No live published posts yet."
                ),
        });
      } else {
        setSyncNotice({
          type: "success",
          text: t(
            `${syncedCount} 件のLive指標を同期しました。`,
            `Synced ${syncedCount} live post(s).`
          ),
        });
      }
    } catch {
      setSyncNotice({
        type: "error",
        text: t("通信エラーが発生しました。", "Network error during sync."),
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleLearnStyle(item: PostMetricRecord) {
    if (!item.captionPreview.trim()) return;
    setLearningId(item.id);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/brand-guidelines/examples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: item.platform as Platform,
          caption: item.captionPreview,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncNotice({
          type: "error",
          text: json.error ?? t("学習への追加に失敗しました。", "Failed to save style example."),
        });
        return;
      }
      setLearnedIds((prev) => new Set(prev).add(item.id));
      setSyncNotice({
        type: "success",
        text: json.added
          ? t(
              `${PLATFORM_SPECS[item.platform].label} のお手本として Brand Voice に追加しました。`,
              `Saved as a ${PLATFORM_SPECS[item.platform].label} Few-Shot example in Brand Voice.`
            )
          : t(
              "すでにお手本に登録されています。",
              "Already saved in Brand Voice examples."
            ),
      });
    } finally {
      setLearningId(null);
    }
  }

  const totalAttempts = logs.length;
  const succeeded = logs.filter((l) => l.status === "published").length;
  const successRate =
    totalAttempts > 0 ? Math.round((succeeded / totalAttempts) * 100) : 0;

  const dryRunCount = logs.filter((l) => l.mode === "dry_run").length;
  const liveCount = logs.filter((l) => l.mode === "live").length;

  const byPlatform = PLATFORMS.map((platform) => ({
    platform,
    label: PLATFORM_SPECS[platform].shortLabel,
    count: logs.filter(
      (l) => l.platform === platform && l.status === "published"
    ).length,
  }));

  const maxCount = Math.max(1, ...byPlatform.map((b) => b.count));

  const topPosts = [...metrics]
    .sort(
      (a, b) =>
        b.likes + b.comments + b.shares - (a.likes + a.comments + a.shares)
    )
    .slice(0, 5);

  const hasSynced = summary.postCount > 0;

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Real Publishing Performance from Publish Logs */}
        <div className="lg:col-span-2 rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-zinc-700" />
              <h2 className="text-sm font-semibold text-zinc-900">
                {t("Publishing Performance（配信ログ集計）", "Publishing Performance")}
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              Dry-Run: {dryRunCount} / Live: {liveCount}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-3">
              <div className="text-[11px] text-zinc-500">Total Published</div>
              <div className="text-xl font-semibold text-zinc-900 mt-0.5">
                {succeeded}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-3">
              <div className="text-[11px] text-zinc-500">Total Attempts</div>
              <div className="text-xl font-semibold text-zinc-900 mt-0.5">
                {totalAttempts}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-50 border border-zinc-100 p-3">
              <div className="text-[11px] text-zinc-500 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Success Rate
              </div>
              <div className="text-xl font-semibold text-zinc-900 mt-0.5">
                {totalAttempts > 0 ? `${successRate}%` : "—"}
              </div>
            </div>
          </div>

          {/* Simple per-platform bar strip */}
          <div className="grid grid-cols-4 gap-3 pt-1">
            {byPlatform.map((item) => (
              <div key={item.platform} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-zinc-700">{item.label}</span>
                  <span className="font-mono text-zinc-500">{item.count}</span>
                </div>
                <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-zinc-900 transition-all"
                    style={{
                      width: `${item.count > 0 ? (item.count / maxCount) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Engagement Metrics */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">
              Engagement Metrics
            </h2>
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncLive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 cursor-pointer"
            >
              {syncing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              {t("Live同期", "Sync Live")}
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="inline-flex items-center gap-1.5 text-zinc-600">
                <Eye className="w-3.5 h-3.5" />
                Impressions
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                {hasSynced && summary.totalImpressions > 0
                  ? summary.totalImpressions.toLocaleString()
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="inline-flex items-center gap-1.5 text-zinc-600">
                <Heart className="w-3.5 h-3.5" />
                Reactions / Likes
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                {hasSynced ? summary.totalLikes.toLocaleString() : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="inline-flex items-center gap-1.5 text-zinc-600">
                <MessageCircle className="w-3.5 h-3.5" />
                Comments &amp; Shares
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                {hasSynced
                  ? (summary.totalComments + summary.totalShares).toLocaleString()
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="inline-flex items-center gap-1.5 text-zinc-600">
                <TrendingUp className="w-3.5 h-3.5" />
                Engagement Rate
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                {summary.engagementRate !== null
                  ? `${summary.engagementRate}%`
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="inline-flex items-center gap-1.5 text-zinc-600">
                <MousePointerClick className="w-3.5 h-3.5" />
                Link Clicks
              </span>
              <span className="font-mono font-semibold text-zinc-900">
                {hasSynced && summary.totalClicks > 0
                  ? summary.totalClicks.toLocaleString()
                  : "—"}
              </span>
            </div>
          </div>

          {syncNotice && (
            <p
              className={cn(
                "text-[11px] rounded-md px-2.5 py-1.5",
                syncNotice.type === "success" && "bg-emerald-50 text-emerald-800",
                syncNotice.type === "info" && "bg-sky-50 text-sky-900",
                syncNotice.type === "error" && "bg-red-50 text-red-700"
              )}
            >
              {syncNotice.text}
            </p>
          )}
        </div>
      </section>

      {/* Top Performing Posts & Brand Learning Loop */}
      {topPosts.length > 0 && (
        <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {t(
                  "Top Performing Posts & Brand Learning Loop",
                  "Top Performing Posts & Brand Learning Loop"
                )}
              </h3>
              <p className="text-xs text-zinc-500">
                {t(
                  "反応の良い投稿を1クリックで Brand Voice のお手本（Few-Shot）へ追加できます。",
                  "Promote high-performing posts directly into Brand Voice Few-Shot examples."
                )}
              </p>
            </div>
            <Link
              href="/brand-voice"
              className="text-xs font-medium text-indigo-700 hover:underline shrink-0"
            >
              {t("Brand Voice を開く", "Open Brand Voice")}
            </Link>
          </div>
          <div className="divide-y divide-zinc-100">
            {topPosts.map((item) => {
              const isLearned = learnedIds.has(item.id);
              const isLearning = learningId === item.id;
              return (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 font-semibold text-[10px] text-zinc-800">
                        {PLATFORM_SPECS[item.platform].shortLabel}
                      </span>
                      <span className="font-medium text-zinc-900 truncate">
                        {item.campaignTitle}
                      </span>
                      {item.externalPostUrl && (
                        <a
                          href={item.externalPostUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-400 hover:text-zinc-700"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 truncate max-w-2xl">
                      {item.captionPreview || "—"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 text-[11px] font-mono text-zinc-600">
                      <span>♥ {item.likes}</span>
                      <span>💬 {item.comments}</span>
                      <span>↻ {item.shares}</span>
                    </div>
                    <button
                      type="button"
                      disabled={isLearning || isLearned || !item.captionPreview}
                      onClick={() => handleLearnStyle(item)}
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer",
                        isLearned
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-50"
                      )}
                    >
                      {isLearning ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <BookOpenCheck className="w-3 h-3" />
                      )}
                      {isLearned
                        ? t("学習済み", "Learned")
                        : t("お手本に追加", "Learn Style")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
