import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  FileEdit,
  Eye,
  CalendarClock,
  Send,
  SlidersHorizontal,
  PlusSquare,
  PlugZap,
  Image as ImageIcon,
} from "lucide-react";
import { PLATFORMS, PLATFORM_SPECS } from "@/types/domain";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getStorageProvider } from "@/lib/storage";
import { isR2Configured } from "@/lib/r2";
import { getActiveAiProvider } from "@/lib/ai/gemini";
import { listCampaigns } from "@/lib/campaign-store";
import { listPublishLogs } from "@/lib/publish-store";
import { getMediaUrl } from "@/lib/storage";
import { AnalyticsSummary } from "@/components/dashboard/analytics-summary";
import { WeeklyPlannerPanel } from "@/components/dashboard/weekly-planner-panel";
import { WeeklyReportPanel } from "@/components/dashboard/weekly-report-panel";
import { CampaignsView } from "@/components/dashboard/campaigns-view";
import type { CalendarCampaignItem } from "@/components/dashboard/content-calendar";
import { BilingualText } from "@/components/i18n/language-provider";

async function DashboardContent() {
  const supabaseReady =
    isSupabaseServerConfigured() && isSupabaseAdminConfigured();
  const storageProvider = getStorageProvider();
  const r2Ready = isR2Configured();
  const aiProvider = getActiveAiProvider();
  const publishMode = process.env.APP_PUBLISH_MODE ?? "dry_run";

  const [bundles, publishLogs] = await Promise.all([
    listCampaigns(),
    listPublishLogs(200),
  ]);

  const calendarItems: CalendarCampaignItem[] = bundles.map((bundle) => {
    const firstAsset = bundle.mediaAssets[0];
    return {
      id: bundle.campaign.id,
      title: bundle.campaign.title,
      rawBriefJp: bundle.campaign.rawBriefJp,
      status: bundle.campaign.status,
      createdAt: bundle.campaign.createdAt,
      thumbUrl: firstAsset ? getMediaUrl(firstAsset.r2Key) : null,
      mediaCount: bundle.mediaAssets.length,
      posts: bundle.platformPosts.map((p) => ({
        platform: p.platform,
        enabled: p.enabled,
        publishStatus: p.publishStatus,
        scheduledAt: p.scheduledAt ?? null,
      })),
    };
  });

  const counts = {
    draft: bundles.filter((b) => b.campaign.status === "draft").length,
    in_review: bundles.filter((b) => b.campaign.status === "in_review").length,
    scheduled: bundles.filter((b) => b.campaign.status === "scheduled").length,
    published: bundles.filter((b) => b.campaign.status === "published").length,
  };

  const metrics = [
    { label: "Draft", labelJp: "下書き", value: counts.draft, icon: FileEdit },
    { label: "In Review", labelJp: "レビュー待ち", value: counts.in_review, icon: Eye },
    { label: "Scheduled", labelJp: "投稿予約", value: counts.scheduled, icon: CalendarClock },
    { label: "Published", labelJp: "公開済み", value: counts.published, icon: Send },
  ];

  const checklist = [
    {
      label: "Next.js App Router, Sharp & AI Pipeline",
      detail: "Smart focal crop, blur/solid pad, X weighted counter, NG words checker ready",
      done: true,
    },
    {
      label: "Supabase (PostgreSQL + Auth)",
      detail: supabaseReady
        ? "Connected to Supabase PostgreSQL"
        : "Optional now — Free tier (no credit card). Run 0001_initial_schema.sql",
      done: supabaseReady,
    },
    {
      label: "Media Storage (R2 / Supabase Storage)",
      detail: r2Ready
        ? "Cloudflare R2 connected"
        : storageProvider === "supabase"
          ? "Supabase Storage (Free 1GB, Public HTTPS ready for IG Live!)"
          : "Local uploads (public/uploads/) — Supabase Storage unlocks IG Live for free",
      done: storageProvider !== "local",
    },
    {
      label: "AI Copywriting & Vision Engine",
      detail:
        aiProvider.provider !== "mock"
          ? `Connected: ${aiProvider.label}`
          : "Optional now — set ANTHROPIC_API_KEY or GEMINI_API_KEY in .env.local",
      done: aiProvider.provider !== "mock",
    },
    {
      label: "Publish Mode",
      detail:
        publishMode === "live"
          ? "Live Official API publishing enabled"
          : "Dry-Run sandbox active (safe while waiting for App Review)",
      done: true,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            alt-design-office.tech
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            AI Marketing Content Hub
          </h1>
          <p className="text-sm text-zinc-600 max-w-2xl">
            <BilingualText
              ja="日本語のブリーフと画像・動画素材をもとに、LinkedIn・X・Facebook・Instagramへ最適化された投稿を自動生成し、レビュー・承認後に配信するコンテンツ基盤です。"
              en="Automatically adapt your marketing briefs, images, and videos for LinkedIn, X, Facebook, and Instagram — review, approve, and publish from one hub."
            />
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/brand-voice"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-800 hover:bg-zinc-50 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Brand Voice
          </Link>
          <Link
            href="/campaigns/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
          >
            <PlusSquare className="w-4 h-4" />
            New Campaign
          </Link>
        </div>
      </header>

      {/* Pipeline metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.label}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-xs font-medium">{metric.label}</span>
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-semibold text-zinc-900">
                  {metric.value}
                </span>
                <span className="text-[11px] text-zinc-400">
                  {metric.labelJp}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Analytics Summary */}
      <AnalyticsSummary logs={publishLogs} />

      {/* Weekly Planner & AI Executive Report */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WeeklyPlannerPanel />
        <WeeklyReportPanel />
      </section>

      {/* Recent Campaigns & Content Calendar */}
      <CampaignsView items={calendarItems} />

      {/* 4 Platforms summary */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">
            Target Platforms &amp; Media Specs
          </h2>
          <Link
            href="/brand-voice"
            className="text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1"
          >
            <BilingualText ja="トーン規定を編集" en="Edit Tone Rules" />
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLATFORMS.map((platform) => {
            const spec = PLATFORM_SPECS[platform];
            return (
              <div
                key={platform}
                className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-xs font-semibold text-zinc-800">
                      {spec.shortLabel}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900">
                        {spec.label}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        {spec.toneSummaryJp}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700">
                    {spec.defaultAspectRatio}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100 text-xs">
                  <div>
                    <div className="text-zinc-400">Size (px)</div>
                    <div className="font-mono text-zinc-800">
                      {spec.recommendedSize}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-400 flex items-center gap-1">
                      <ImageIcon className="w-3 h-3" />
                      Max Images
                    </div>
                    <div className="font-medium text-zinc-800">
                      {spec.maxImages} 枚
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-400">Limit (JP)</div>
                    <div className="font-medium text-zinc-800">
                      ~{spec.approxJpChars.toLocaleString()} 字
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Setup Checklist & Quick Links */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Environment Status
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              <BilingualText
                ja="外部APIキーは後から接続できます。未設定時はローカルストレージ＆フォールバックAIで全フローを試せます。"
                en="External API keys can be connected anytime. Local storage and fallback AI keep the full workflow runnable."
              />
            </p>
          </div>

          <ul className="divide-y divide-zinc-100">
            {checklist.map((item) => (
              <li
                key={item.label}
                className="py-3 flex items-start gap-3 text-sm"
              >
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-zinc-900">{item.label}</div>
                  <div className="text-xs text-zinc-500">{item.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-zinc-900">
            Quick Actions
          </h2>

          <div className="space-y-2.5">
            <Link
              href="/brand-voice"
              className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
            >
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="w-4 h-4 text-zinc-700" />
                <div>
                  <div className="text-sm font-medium text-zinc-900">
                    Brand Voice Manager
                  </div>
                  <div className="text-xs text-zinc-500">
                    トーン・NGワード・X文字数テスト
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-400" />
            </Link>

            <Link
              href="/campaigns/new"
              className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
            >
              <div className="flex items-center gap-3">
                <PlusSquare className="w-4 h-4 text-zinc-700" />
                <div>
                  <div className="text-sm font-medium text-zinc-900">
                    Create Campaign
                  </div>
                  <div className="text-xs text-zinc-500">
                    アップロード・リサイズ・AI生成
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-400" />
            </Link>

            <Link
              href="/settings/connections"
              className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
            >
              <div className="flex items-center gap-3">
                <PlugZap className="w-4 h-4 text-zinc-700" />
                <div>
                  <div className="text-sm font-medium text-zinc-900">
                    Social Connections
                  </div>
                  <div className="text-xs text-zinc-500">
                    OAuth &amp; Dry-Run 状態確認
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-400" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
          <BilingualText ja="ダッシュボードを読み込み中です..." en="Loading dashboard..." />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
