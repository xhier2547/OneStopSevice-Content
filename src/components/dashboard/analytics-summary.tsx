"use client";

import { BarChart3, CheckCircle2, Eye, MousePointerClick, TrendingUp } from "lucide-react";
import { PLATFORMS, PLATFORM_SPECS } from "@/types/domain";
import type { PublishLogRecord } from "@/lib/publish-store";
import { useLanguage } from "@/components/i18n/language-provider";

export function AnalyticsSummary({ logs }: { logs: PublishLogRecord[] }) {
  const { t } = useLanguage();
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

  return (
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

      {/* Engagement Strip (Demo / Ready for Live API) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900">
            Engagement Metrics
          </h2>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
            {t("Demo / API準備中", "Demo / API Pending")}
          </span>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between py-2 border-b border-zinc-100">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <Eye className="w-3.5 h-3.5" />
              Impressions
            </span>
            <span className="font-mono font-semibold text-zinc-400">
              {t("Live API 接続後", "After Live API")}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-zinc-100">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <TrendingUp className="w-3.5 h-3.5" />
              Engagement Rate
            </span>
            <span className="font-mono font-semibold text-zinc-400">
              {t("Live API 接続後", "After Live API")}
            </span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <MousePointerClick className="w-3.5 h-3.5" />
              Link Clicks
            </span>
            <span className="font-mono font-semibold text-zinc-400">
              {t("Live API 接続後", "After Live API")}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
