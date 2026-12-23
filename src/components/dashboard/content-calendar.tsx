"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  PLATFORMS,
  PLATFORM_SPECS,
  type CampaignStatus,
  type Platform,
  type PublishStatus,
} from "@/types/domain";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

export interface CalendarCampaignItem {
  id: string;
  title: string;
  rawBriefJp: string;
  status: CampaignStatus;
  createdAt: string;
  thumbUrl: string | null;
  mediaCount: number;
  posts: {
    platform: Platform;
    enabled: boolean;
    publishStatus: PublishStatus;
    scheduledAt: string | null;
  }[];
}

interface CalendarPill {
  key: string;
  campaignId: string;
  href: string;
  label: string;
  shortLabel: string;
  timeLabel?: string;
  scheduledAt?: string;
  publishStatus?: PublishStatus;
  styleClass: string;
  platform: Platform | "draft";
}

const WEEKDAYS_JP = ["日", "月", "火", "水", "木", "金", "土"];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_EN = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const PLATFORM_PILL_STYLE: Record<Platform, string> = {
  linkedin: "bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100",
  x: "bg-zinc-900 text-white border-zinc-900 hover:bg-zinc-800",
  facebook: "bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100",
  instagram: "bg-pink-50 text-pink-800 border-pink-200 hover:bg-pink-100",
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ContentCalendar({
  items,
  onReschedule,
}: {
  items: CalendarCampaignItem[];
  onReschedule?: (
    campaignId: string,
    platform: Platform,
    newScheduledAtIso: string
  ) => Promise<boolean>;
}) {
  const { locale, t } = useLanguage();
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [platformFilter, setPlatformFilter] = useState<Platform | "all">("all");
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);
  const [reschedulingKey, setReschedulingKey] = useState<string | null>(null);
  const [calendarNote, setCalendarNote] = useState<string | null>(null);

  const todayKey = toDateKey(today);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const list: { dateKey: string; day: number; inMonth: boolean }[] = [];

    // Leading days from previous month
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthLastDay - i);
      list.push({ dateKey: toDateKey(d), day: d.getDate(), inMonth: false });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      list.push({ dateKey: toDateKey(d), day, inMonth: true });
    }

    // Trailing days to complete 5 or 6 full rows
    let nextDay = 1;
    while (list.length % 7 !== 0) {
      const d = new Date(viewYear, viewMonth + 1, nextDay++);
      list.push({ dateKey: toDateKey(d), day: d.getDate(), inMonth: false });
    }

    return list;
  }, [viewYear, viewMonth]);

  const pillsByDate = useMemo(() => {
    const map = new Map<string, CalendarPill[]>();

    const pushPill = (dateKey: string, pill: CalendarPill) => {
      const existing = map.get(dateKey) ?? [];
      existing.push(pill);
      map.set(dateKey, existing);
    };

    for (const item of items) {
      const scheduledPosts = item.posts.filter(
        (p) => p.enabled && Boolean(p.scheduledAt)
      );

      if (scheduledPosts.length > 0) {
        for (const post of scheduledPosts) {
          if (platformFilter !== "all" && post.platform !== platformFilter) {
            continue;
          }
          const dt = new Date(post.scheduledAt!);
          if (Number.isNaN(dt.getTime())) continue;
          const dateKey = toDateKey(dt);
          const timeLabel = `${String(dt.getHours()).padStart(2, "0")}:${String(
            dt.getMinutes()
          ).padStart(2, "0")}`;
          const spec = PLATFORM_SPECS[post.platform];

          pushPill(dateKey, {
            key: `${item.id}-${post.platform}`,
            campaignId: item.id,
            href: `/campaigns/${item.id}?platform=${post.platform}`,
            label: item.title,
            shortLabel: spec.shortLabel,
            timeLabel,
            scheduledAt: post.scheduledAt ?? undefined,
            publishStatus: post.publishStatus,
            styleClass: PLATFORM_PILL_STYLE[post.platform],
            platform: post.platform,
          });
        }
      } else if (platformFilter === "all") {
        const dt = new Date(item.createdAt);
        if (Number.isNaN(dt.getTime())) continue;
        pushPill(toDateKey(dt), {
          key: `${item.id}-draft`,
          campaignId: item.id,
          href: `/campaigns/${item.id}`,
          label: item.title,
          shortLabel: t("下書き/確認中", "Draft / Review"),
          styleClass:
            "bg-zinc-50 text-zinc-600 border-dashed border-zinc-300 hover:bg-zinc-100",
          platform: "draft",
        });
      }
    }

    return map;
  }, [items, platformFilter, t]);

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
  }

  async function handleDropOnDate(
    e: React.DragEvent<HTMLDivElement>,
    targetDateKey: string
  ) {
    e.preventDefault();
    setDragOverDateKey(null);
    if (!onReschedule) return;

    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return;

    let payload: {
      campaignId?: string;
      platform?: Platform;
      scheduledAt?: string;
    };
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }

    if (!payload.campaignId || !payload.platform || !payload.scheduledAt) return;

    const origDate = new Date(payload.scheduledAt);
    const origHour = Number.isNaN(origDate.getTime()) ? 9 : origDate.getHours();
    const origMin = Number.isNaN(origDate.getTime()) ? 0 : origDate.getMinutes();

    const [y, m, d] = targetDateKey.split("-").map(Number);
    if (!y || !m || !d) return;

    const nextDate = new Date(y, m - 1, d, origHour, origMin, 0);
    if (toDateKey(origDate) === targetDateKey) return;

    const pillKey = `${payload.campaignId}-${payload.platform}`;
    setReschedulingKey(pillKey);
    setCalendarNote(null);

    const ok = await onReschedule(
      payload.campaignId,
      payload.platform,
      nextDate.toISOString()
    );
    setReschedulingKey(null);
    setCalendarNote(
      ok
        ? t(
            `予定日を ${targetDateKey} に変更しました。`,
            `Rescheduled to ${targetDateKey}.`
          )
        : t(
            "予定日の変更に失敗しました。",
            "Failed to reschedule post."
          )
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-zinc-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-zinc-50/70">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 cursor-pointer"
            aria-label="前月"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-[100px] text-center text-sm font-semibold text-zinc-900">
            {locale === "en"
              ? `${MONTHS_EN[viewMonth]} ${viewYear}`
              : `${viewYear}年${viewMonth + 1}月`}
          </div>
          <button
            type="button"
            onClick={goNextMonth}
            className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 cursor-pointer"
            aria-label={t("次月", "Next month")}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="ml-1 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            {t("今月", "Today")}
          </button>
          {onReschedule && (
            <span className="ml-1 text-[11px] text-zinc-400">
              {calendarNote ??
                t(
                  "予約投稿はドラッグ＆ドロップで日付変更できます",
                  "Drag scheduled posts to reschedule"
                )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlatformFilter("all")}
            className={cn(
              "px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors",
              platformFilter === "all"
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
            )}
          >
            {t("すべて", "All")}
          </button>
          {PLATFORMS.map((platform) => (
            <button
              key={platform}
              type="button"
              onClick={() => setPlatformFilter(platform)}
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors",
                platformFilter === platform
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
              )}
            >
              {PLATFORM_SPECS[platform].label}
            </button>
          ))}
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 border-b border-zinc-200 bg-zinc-50/40">
        {(locale === "en" ? WEEKDAYS_EN : WEEKDAYS_JP).map((day, idx) => (
          <div
            key={day}
            className={cn(
              "py-2 text-center text-[11px] font-semibold",
              idx === 0
                ? "text-rose-600"
                : idx === 6
                  ? "text-sky-600"
                  : "text-zinc-500"
            )}
          >
            {day}
          </div>
        ))}
      </div>

      {/* Month grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100">
        {cells.map((cell) => {
          const pills = pillsByDate.get(cell.dateKey) ?? [];
          const isToday = cell.dateKey === todayKey;

          return (
            <div
              key={cell.dateKey}
              onDragOver={(e) => {
                if (!onReschedule) return;
                e.preventDefault();
                if (dragOverDateKey !== cell.dateKey) {
                  setDragOverDateKey(cell.dateKey);
                }
              }}
              onDragLeave={() => {
                if (dragOverDateKey === cell.dateKey) {
                  setDragOverDateKey(null);
                }
              }}
              onDrop={(e) => handleDropOnDate(e, cell.dateKey)}
              className={cn(
                "min-h-[104px] p-1.5 flex flex-col gap-1 transition-colors",
                !cell.inMonth && "bg-zinc-50/60",
                dragOverDateKey === cell.dateKey &&
                  "bg-indigo-50 ring-2 ring-inset ring-indigo-300"
              )}
            >
              <div className="flex items-center justify-end">
                <span
                  className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-medium",
                    isToday
                      ? "bg-zinc-900 text-white font-semibold"
                      : cell.inMonth
                        ? "text-zinc-700"
                        : "text-zinc-400"
                  )}
                >
                  {cell.day}
                </span>
              </div>

              <div className="space-y-1">
                {pills.map((pill) => {
                  const canDrag =
                    Boolean(onReschedule) &&
                    pill.platform !== "draft" &&
                    pill.publishStatus !== "published";
                  return (
                    <Link
                      key={pill.key}
                      href={pill.href}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) return;
                        e.dataTransfer.setData(
                          "application/json",
                          JSON.stringify({
                            campaignId: pill.campaignId,
                            platform: pill.platform,
                            scheduledAt: pill.scheduledAt,
                          })
                        );
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className={cn(
                        "block rounded-md border px-1.5 py-1 text-[10px] leading-tight transition-colors",
                        pill.styleClass,
                        canDrag && "cursor-grab active:cursor-grabbing",
                        reschedulingKey === pill.key && "opacity-50"
                      )}
                      title={`${pill.shortLabel} ${pill.timeLabel ?? ""} ${pill.label}`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold">
                        <span>{pill.shortLabel}</span>
                        {pill.timeLabel && (
                          <span className="font-mono opacity-80">
                            {pill.timeLabel}
                          </span>
                        )}
                      </div>
                      <div className="truncate opacity-90">{pill.label}</div>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
