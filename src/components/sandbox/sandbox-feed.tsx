"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, PlusSquare, Radio } from "lucide-react";
import {
  PLATFORMS,
  PLATFORM_SPECS,
  type Platform,
  type PlatformMediaVariant,
  type PlatformPost,
} from "@/types/domain";
import { SocialFeedMockup } from "@/components/campaigns/social-feed-mockup";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

interface VariantWithUrl extends PlatformMediaVariant {
  url: string | null;
}

export interface SandboxFeedItem {
  campaignId: string;
  campaignTitle: string;
  post: PlatformPost;
  variants: VariantWithUrl[];
  publishedAt: string;
}

export function SandboxFeed({
  items,
  initialPlatform,
}: {
  items: SandboxFeedItem[];
  initialPlatform?: Platform | "all";
}) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<Platform | "all">(
    initialPlatform ?? "all"
  );

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.post.platform === filter);
  }, [items, filter]);

  const countByPlatform = useMemo(() => {
    const map: Record<Platform, number> = {
      linkedin: 0,
      x: 0,
      facebook: 0,
      instagram: 0,
    };
    for (const item of items) {
      map[item.post.platform]++;
    }
    return map;
  }, [items]);

  return (
    <div className="space-y-6">
      {/* Platform Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
            filter === "all"
              ? "bg-zinc-900 text-white border-zinc-900"
              : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
          )}
        >
          {t("すべて", "All")}
          <span
            className={cn(
              "px-1.5 py-0.5 rounded-full text-[10px] font-mono",
              filter === "all"
                ? "bg-zinc-700 text-zinc-100"
                : "bg-zinc-100 text-zinc-600"
            )}
          >
            {items.length}
          </span>
        </button>

        {PLATFORMS.map((platform) => {
          const spec = PLATFORM_SPECS[platform];
          const active = filter === platform;
          return (
            <button
              key={platform}
              type="button"
              onClick={() => setFilter(platform)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                active
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
              )}
            >
              {spec.label}
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10px] font-mono",
                  active
                    ? "bg-zinc-700 text-zinc-100"
                    : "bg-zinc-100 text-zinc-600"
                )}
              >
                {countByPlatform[platform]}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center space-y-3">
          <Radio className="w-7 h-7 text-zinc-400 mx-auto" />
          <p className="text-sm font-medium text-zinc-800">
            {t(
              "まだ Sandbox に公開された投稿がありません",
              "No posts published to Sandbox yet"
            )}
          </p>
          <p className="text-xs text-zinc-500">
            {t(
              "キャンペーンのレビュー画面から「Publish Now (Dry-Run)」または「4SNSまとめて公開 (Sandbox)」を押すとここに表示されます。",
              'Click "Publish Now (Dry-Run)" or "Publish All 4 (Sandbox)" in Review Studio to see posts appear here.'
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              {t("Dashboard へ", "Go to Dashboard")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/campaigns/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              {t("新規キャンペーン作成", "New Campaign")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {filtered.map((item) => (
            <div key={item.post.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
                <Link
                  href={`/campaigns/${item.campaignId}?platform=${item.post.platform}`}
                  className="font-medium text-zinc-800 hover:underline truncate"
                >
                  {item.campaignTitle}
                </Link>
                <span className="font-mono shrink-0">
                  {new Date(item.publishedAt).toLocaleString("ja-JP")}
                </span>
              </div>
              <SocialFeedMockup
                platform={item.post.platform}
                post={item.post}
                variants={item.variants}
              />
              {item.post.externalPostId && (
                <div className="px-1 text-[10px] font-mono text-zinc-400">
                  Dry-Run ID: {item.post.externalPostId}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
