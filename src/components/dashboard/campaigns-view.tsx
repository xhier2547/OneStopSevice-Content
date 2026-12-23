"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Copy,
  Image as ImageIcon,
  List,
  PlusSquare,
  Trash2,
} from "lucide-react";
import {
  ContentCalendar,
  type CalendarCampaignItem,
} from "@/components/dashboard/content-calendar";
import type { Platform } from "@/types/domain";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700 border-zinc-200",
  generating: "bg-sky-50 text-sky-700 border-sky-200",
  in_review: "bg-amber-50 text-amber-800 border-amber-200",
  scheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  publishing: "bg-sky-50 text-sky-700 border-sky-200",
  published: "bg-emerald-50 text-emerald-700 border-emerald-200",
  partial_failed: "bg-red-50 text-red-700 border-red-200",
};

export function CampaignsView({
  items: initialItems,
}: {
  items: CalendarCampaignItem[];
}) {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [items, setItems] = useState<CalendarCampaignItem[]>(initialItems);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  async function handleDuplicate(item: CalendarCampaignItem) {
    setDuplicatingId(item.id);
    try {
      const res = await fetch(`/api/campaigns/${item.id}/duplicate`, {
        method: "POST",
      });
      if (res.ok) {
        const json = await res.json();
        setItems((prev) => [json.data as CalendarCampaignItem, ...prev]);
        router.refresh();
      }
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleDelete(item: CalendarCampaignItem) {
    if (
      !window.confirm(
        t(`「${item.title}」を削除しますか？`, `Delete "${item.title}"?`)
      )
    ) {
      return;
    }
    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/campaigns/${item.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
        router.refresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleReschedule(
    campaignId: string,
    platform: Platform,
    newScheduledAtIso: string
  ): Promise<boolean> {
    const previous = items;
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== campaignId) return item;
        return {
          ...item,
          posts: item.posts.map((p) => {
            if (p.platform !== platform) return p;
            return {
              ...p,
              scheduledAt: newScheduledAtIso,
              publishStatus:
                p.publishStatus === "published" ? "published" : "scheduled",
            };
          }),
        };
      })
    );

    try {
      const res = await fetch(
        `/api/campaigns/${campaignId}/posts/${platform}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduledAt: newScheduledAtIso,
            publishStatus: "scheduled",
          }),
        }
      );
      if (!res.ok) {
        setItems(previous);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setItems(previous);
      return false;
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-zinc-900">
          Content Schedule &amp; Campaigns
        </h2>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                view === "list"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              )}
            >
              <List className="w-3.5 h-3.5" />
              {t("リスト", "List")}
            </button>
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer",
                view === "calendar"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              )}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              {t("カレンダー", "Calendar")}
            </button>
          </div>

          <Link
            href="/campaigns/new"
            className="text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1"
          >
            {t("新規作成", "New")}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {view === "calendar" ? (
        <ContentCalendar items={items} onReschedule={handleReschedule} />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-800">
            {t("まだキャンペーンがありません", "No campaigns yet")}
          </p>
          <p className="text-xs text-zinc-500">
            {t(
              "画像をアップロードして、4プラットフォーム向けの日本語コピー＆スマートリサイズをお試しください。",
              "Upload an image or video to generate adapted copy and smart-resized media for all 4 platforms."
            )}
          </p>
          <Link
            href="/campaigns/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
          >
            <PlusSquare className="w-4 h-4" />
            {t("最初のキャンペーンを作成", "Create first campaign")}
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
          {items.map((item) => {
            const badgeClass =
              STATUS_BADGE[item.status] ?? STATUS_BADGE.draft;
            const scheduledCount = item.posts.filter(
              (p) => p.enabled && p.scheduledAt
            ).length;

            return (
              <div
                key={item.id}
                className="flex items-center gap-3 p-4 hover:bg-zinc-50 transition-colors"
              >
                <Link
                  href={`/campaigns/${item.id}`}
                  className="flex items-center gap-4 min-w-0 flex-1"
                >
                  <div className="w-14 h-14 rounded-lg bg-zinc-100 border border-zinc-200 overflow-hidden shrink-0 flex items-center justify-center">
                    {item.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-zinc-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-900 truncate">
                        {item.title}
                      </h3>
                      <span
                        className={cn(
                          "text-[10px] uppercase tracking-wide font-medium px-2 py-0.5 rounded-full border",
                          badgeClass
                        )}
                      >
                        {item.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">
                      {item.rawBriefJp}
                    </p>
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-zinc-400">
                      <span>
                        {item.mediaCount} {t("件", "media")}
                      </span>
                      {scheduledCount > 0 && (
                        <span className="text-indigo-600 font-medium">
                          {t(
                            `予約済み ${scheduledCount} SNS`,
                            `${scheduledCount} scheduled`
                          )}
                        </span>
                      )}
                      <span>
                        {new Date(item.createdAt).toLocaleString(
                          locale === "en" ? "en-US" : "ja-JP"
                        )}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </Link>

                <button
                  type="button"
                  disabled={duplicatingId === item.id}
                  onClick={() => handleDuplicate(item)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  title={t("複製", "Duplicate")}
                  aria-label={`Duplicate ${item.title}`}
                >
                  <Copy className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  title={t("削除", "Delete")}
                  aria-label={`Delete ${item.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
