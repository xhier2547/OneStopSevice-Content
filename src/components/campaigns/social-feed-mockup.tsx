"use client";

import { useState } from "react";
import {
  ThumbsUp,
  MessageSquare,
  Repeat2,
  Send,
  Heart,
  Bookmark,
  Share2,
  MoreHorizontal,
  Globe,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Pencil,
} from "lucide-react";
import {
  PLATFORM_SPECS,
  type Platform,
  type PlatformMediaVariant,
  type PlatformPost,
} from "@/types/domain";
import { FOLD_LINE_LIMITS } from "@/lib/japanese-marketing";
import { useLanguage } from "@/components/i18n/language-provider";
import { countXWeightedChars, X_MAX_WEIGHT } from "@/lib/x-text";
import { cn } from "@/lib/utils";

export type PreviewReadingMode = "collapsed" | "full";

interface VariantWithUrl extends PlatformMediaVariant {
  url: string | null;
}

interface SocialFeedMockupProps {
  platform: Platform;
  post: PlatformPost;
  variants: VariantWithUrl[];
  brandName?: string;
  onEditClick?: () => void;
  readingMode?: PreviewReadingMode;
}

function truncateForFeed(
  text: string,
  maxLines: number,
  maxChars: number
): { text: string; truncated: boolean } {
  const lines = text.split(/\r?\n/);
  let truncated = false;
  let candidate = text;

  if (lines.length > maxLines) {
    candidate = lines.slice(0, maxLines).join("\n");
    truncated = true;
  }

  if (candidate.length > maxChars) {
    candidate = candidate.slice(0, maxChars).replace(/\s+$/, "");
    truncated = true;
  }

  return { text: candidate, truncated };
}

const STATUS_PILL_STYLE: Record<string, string> = {
  pending: "bg-zinc-100 text-zinc-600 border-zinc-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  scheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  publishing: "bg-sky-50 text-sky-700 border-sky-200",
  published: "bg-emerald-100 text-emerald-800 border-emerald-300",
  failed: "bg-red-50 text-red-700 border-red-200",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "text-[10px] uppercase tracking-wide font-medium px-2 py-0.5 rounded-full border",
        STATUS_PILL_STYLE[status] ?? STATUS_PILL_STYLE.pending
      )}
    >
      {status}
    </span>
  );
}

function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov")
  );
}

function renderRichText(text: string, linkClass: string) {
  const tokens = text.split(/(https?:\/\/[^\s\u3000]+|#[^\s#\u3000]+)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("http://") || token.startsWith("https://")) {
      return (
        <span key={idx} className={linkClass}>
          {token}
        </span>
      );
    }
    if (token.startsWith("#")) {
      return (
        <span key={idx} className={linkClass}>
          {token}
        </span>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

export function SocialFeedMockup({
  platform,
  post,
  variants,
  brandName = "alt-design-office.tech",
  onEditClick,
  readingMode = "collapsed",
}: SocialFeedMockupProps) {
  const { t } = useLanguage();
  const [override, setOverride] = useState<{
    mode: PreviewReadingMode;
    expanded: boolean;
  } | null>(null);
  const [carouselIdx, setCarouselIdx] = useState(0);

  const isExpanded =
    override && override.mode === readingMode
      ? override.expanded
      : readingMode === "full";
  const toggleExpanded = () =>
    setOverride({ mode: readingMode, expanded: !isExpanded });

  const spec = PLATFORM_SPECS[platform];
  const images = variants
    .filter((v) => v.selected && Boolean(v.url))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, spec.maxImages);

  const safeCarouselIdx =
    images.length > 0 ? Math.min(carouselIdx, images.length - 1) : 0;

  const caption = post.editedCaptionJp;
  const hashtagsLine = post.hashtags.join(" ");

  const hasRawUrl = /https?:\/\//i.test(caption);
  const xWeight = platform === "x" ? countXWeightedChars(caption) : 0;
  const isXOver = platform === "x" && xWeight > X_MAX_WEIGHT;

  const renderFoldBadgeAndToggle = (isFoldable: boolean) => {
    const foldBadge = isFoldable ? (
      <span
        className={cn(
          "text-[10px] font-medium px-2 py-0.5 rounded-full border",
          !isExpanded
            ? "bg-amber-50 text-amber-800 border-amber-200"
            : "bg-zinc-100 text-zinc-600 border-zinc-200"
        )}
      >
        {!isExpanded
          ? t("折り返しあり", "Folded")
          : t("全文表示中", "Full")}
      </span>
    ) : (
      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">
        {t("全文表示", "Fits in feed")}
      </span>
    );

    const cardToggle = isFoldable ? (
      <button
        type="button"
        onClick={toggleExpanded}
        className="inline-flex items-center px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
      >
        {isExpanded ? t("省略", "Fold") : t("全文", "Full")}
      </button>
    ) : null;

    return { foldBadge, cardToggle };
  };

  const editButton = onEditClick ? (
    <button
      type="button"
      onClick={onEditClick}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
    >
      <Pencil className="w-3 h-3" />
      {t("このSNSを編集", "Edit")}
    </button>
  ) : null;

  if (platform === "linkedin") {
    const { text: foldedText, truncated } = truncateForFeed(
      caption,
      3,
      FOLD_LINE_LIMITS.linkedin
    );
    const hasHiddenHashtags = hashtagsLine.length > 0;
    const isFoldable = truncated || hasHiddenHashtags;
    const showFolded = !isExpanded && isFoldable;
    const { foldBadge, cardToggle } = renderFoldBadgeAndToggle(isFoldable);

    return (
      <article className="rounded-xl border border-zinc-200 bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#0a66c2]">
              LinkedIn Preview
            </span>
            <StatusBadge status={post.publishStatus} />
            {foldBadge}
          </div>
          <div className="flex items-center gap-1.5">
            {cardToggle}
            {editButton}
          </div>
        </div>

        {/* LinkedIn header */}
        <div className="p-4 pb-2 flex items-start gap-2.5">
          <div className="w-11 h-11 rounded-md bg-zinc-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
            alt
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-sm font-semibold text-zinc-900 truncate">
              {brandName}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">
              デザイン＆テクノロジーオフィス
            </div>
            <div className="text-[11px] text-zinc-400 inline-flex items-center gap-1 mt-0.5">
              <span>たった今</span>
              <span>•</span>
              <Globe className="w-3 h-3" />
            </div>
          </div>
        </div>

        {/* Caption with realistic feed fold */}
        <div className="px-4 pb-3 space-y-2 text-[13px] leading-relaxed text-zinc-800">
          <div className="whitespace-pre-wrap break-words">
            {renderRichText(
              showFolded ? foldedText : caption,
              "text-[#0a66c2] hover:underline"
            )}
            {showFolded && (
              <>
                <span className="text-zinc-500">… </span>
                <button
                  type="button"
                  onClick={toggleExpanded}
                  className="text-xs font-medium text-zinc-500 hover:text-[#0a66c2] cursor-pointer"
                >
                  {t("さらに表示", "See more")}
                </button>
              </>
            )}
          </div>
          {!showFolded && hashtagsLine && (
            <div className="text-xs font-medium text-[#0a66c2] break-words">
              {hashtagsLine}
            </div>
          )}
          {!showFolded && isFoldable && (
            <button
              type="button"
              onClick={toggleExpanded}
              className="text-xs font-medium text-zinc-500 hover:text-[#0a66c2] cursor-pointer"
            >
              {t("折りたたむ", "Show less")}
            </button>
          )}
        </div>

        {/* Media */}
        {images.length === 1 && images[0].url && (
          <div className="bg-zinc-100 border-y border-zinc-100">
            {isVideoUrl(images[0].url) ? (
              <video
                src={images[0].url}
                controls
                playsInline
                className="w-full max-h-[420px] bg-black mx-auto"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={images[0].url}
                alt="LinkedIn post media"
                className="w-full max-h-[420px] object-contain mx-auto"
              />
            )}
          </div>
        )}
        {images.length > 1 && (
          <div className="grid grid-cols-2 gap-0.5 bg-zinc-200 border-y border-zinc-100">
            {images.slice(0, 4).map((img, idx) => (
              <div key={img.id} className="relative bg-zinc-100 aspect-square overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url!}
                  alt={`LinkedIn media ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                {idx === 3 && images.length > 4 && (
                  <div className="absolute inset-0 bg-zinc-900/55 flex items-center justify-center text-white text-xl font-semibold">
                    +{images.length - 4}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Footer actions */}
        <div className="px-4 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-600 mt-auto">
          <span className="inline-flex items-center gap-1.5">
            <ThumbsUp className="w-4 h-4" />
            おすすめ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" />
            コメント
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Repeat2 className="w-4 h-4" />
            再投稿
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Send className="w-4 h-4" />
            送信
          </span>
        </div>
      </article>
    );
  }

  if (platform === "x") {
    const { text: foldedText, truncated } = truncateForFeed(
      caption,
      6,
      FOLD_LINE_LIMITS.x
    );
    const showFolded = !isExpanded && truncated;
    const { foldBadge, cardToggle } = renderFoldBadgeAndToggle(truncated);

    return (
      <article className="rounded-xl border border-zinc-200 bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-zinc-900">
              X (Twitter) Preview
            </span>
            <StatusBadge status={post.publishStatus} />
            {foldBadge}
            {isXOver && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                <AlertTriangle className="w-3 h-3" />
                {xWeight}/{X_MAX_WEIGHT}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {cardToggle}
            {editButton}
          </div>
        </div>

        <div className="p-4 flex gap-3 flex-1">
          <div className="w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
            alt
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm leading-tight">
              <span className="font-bold text-zinc-900">{brandName}</span>
              <span className="text-xs text-zinc-500">
                @alt_design_tech · たった今
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-[14px] leading-relaxed text-zinc-900 whitespace-pre-wrap break-words">
                {renderRichText(showFolded ? foldedText : caption, "text-sky-600")}
                {showFolded && <span className="text-zinc-500">…</span>}
              </div>
              {truncated && (
                <button
                  type="button"
                  onClick={toggleExpanded}
                  className="text-xs font-medium text-sky-600 hover:underline cursor-pointer"
                >
                  {isExpanded
                    ? t("折りたたむ", "Show less")
                    : t("さらに表示", "Show more")}
                </button>
              )}
            </div>

            {/* X Media Grid (1, 2, 3, or 4) */}
            {images.length === 1 && images[0].url && (
              <div className="rounded-2xl overflow-hidden border border-zinc-200 aspect-video bg-zinc-100">
                {isVideoUrl(images[0].url) ? (
                  <video
                    src={images[0].url}
                    controls
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={images[0].url}
                    alt="X media"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            )}
            {images.length === 2 && (
              <div className="grid grid-cols-2 gap-0.5 rounded-2xl overflow-hidden border border-zinc-200 aspect-video bg-zinc-200">
                {images.map((img, idx) => (
                  <div key={img.id} className="bg-zinc-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url!}
                      alt={`X media ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
            {images.length === 3 && (
              <div className="grid grid-cols-2 grid-rows-2 gap-0.5 rounded-2xl overflow-hidden border border-zinc-200 aspect-video bg-zinc-200">
                <div className="row-span-2 bg-zinc-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[0].url!}
                    alt="X media 1"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="bg-zinc-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[1].url!}
                    alt="X media 2"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="bg-zinc-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[2].url!}
                    alt="X media 3"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}
            {images.length >= 4 && (
              <div className="grid grid-cols-2 grid-rows-2 gap-0.5 rounded-2xl overflow-hidden border border-zinc-200 aspect-video bg-zinc-200">
                {images.slice(0, 4).map((img, idx) => (
                  <div key={img.id} className="bg-zinc-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url!}
                      alt={`X media ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* X Footer icons */}
            <div className="pt-1 flex items-center justify-between text-zinc-500 max-w-sm">
              <MessageSquare className="w-4 h-4" />
              <Repeat2 className="w-4 h-4" />
              <Heart className="w-4 h-4" />
              <Bookmark className="w-4 h-4" />
              <Share2 className="w-4 h-4" />
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (platform === "facebook") {
    const { text: foldedText, truncated } = truncateForFeed(
      caption,
      4,
      FOLD_LINE_LIMITS.facebook
    );
    const hasHiddenHashtags = hashtagsLine.length > 0;
    const isFoldable = truncated || hasHiddenHashtags;
    const showFolded = !isExpanded && isFoldable;
    const { foldBadge, cardToggle } = renderFoldBadgeAndToggle(isFoldable);

    return (
      <article className="rounded-xl border border-zinc-200 bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-indigo-700">
              Facebook Preview
            </span>
            <StatusBadge status={post.publishStatus} />
            {foldBadge}
          </div>
          <div className="flex items-center gap-1.5">
            {cardToggle}
            {editButton}
          </div>
        </div>

        <div className="p-4 pb-2 flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
            alt
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-semibold text-zinc-900 truncate">
              {brandName}
            </div>
            <div className="text-[11px] text-zinc-500 inline-flex items-center gap-1 mt-0.5">
              <span>たった今</span>
              <span>·</span>
              <Globe className="w-3 h-3" />
            </div>
          </div>
        </div>

        <div className="px-4 pb-3 space-y-2 text-[13px] leading-relaxed text-zinc-800">
          <div className="whitespace-pre-wrap break-words">
            {renderRichText(
              showFolded ? foldedText : caption,
              "text-indigo-600 hover:underline"
            )}
            {showFolded && (
              <>
                <span className="text-zinc-500">… </span>
                <button
                  type="button"
                  onClick={toggleExpanded}
                  className="text-xs font-medium text-zinc-600 hover:text-indigo-600 cursor-pointer"
                >
                  {t("もっと見る", "See more")}
                </button>
              </>
            )}
          </div>
          {!showFolded && hashtagsLine && (
            <div className="text-xs font-medium text-indigo-600 break-words">
              {hashtagsLine}
            </div>
          )}
          {!showFolded && isFoldable && (
            <button
              type="button"
              onClick={toggleExpanded}
              className="text-xs font-medium text-zinc-500 hover:text-indigo-600 cursor-pointer"
            >
              {t("折りたたむ", "Show less")}
            </button>
          )}
        </div>

        {images.length === 1 && images[0].url && (
          <div className="relative bg-zinc-100 border-y border-zinc-100">
            {isVideoUrl(images[0].url) ? (
              <>
                <span className="absolute top-3 left-3 z-10 px-2 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-semibold tracking-wider">
                  REELS
                </span>
                <video
                  src={images[0].url}
                  controls
                  playsInline
                  className="w-full max-h-[420px] bg-black mx-auto"
                />
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={images[0].url}
                alt="Facebook post media"
                className="w-full max-h-[420px] object-contain mx-auto"
              />
            )}
          </div>
        )}
        {images.length > 1 && (
          <div className="grid grid-cols-2 gap-0.5 bg-zinc-200 border-y border-zinc-100">
            {images.slice(0, 4).map((img, idx) => (
              <div key={img.id} className="relative bg-zinc-100 aspect-square overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url!}
                  alt={`Facebook media ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                {idx === 3 && images.length > 4 && (
                  <div className="absolute inset-0 bg-zinc-900/55 flex items-center justify-center text-white text-xl font-semibold">
                    +{images.length - 4}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="px-4 py-2.5 flex items-center justify-around text-xs font-medium text-zinc-600 border-t border-zinc-100 mt-auto">
          <span className="inline-flex items-center gap-1.5">
            <ThumbsUp className="w-4 h-4" />
            いいね！
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" />
            コメントする
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Share2 className="w-4 h-4" />
            シェア
          </span>
        </div>
      </article>
    );
  }

  // Instagram
  const currentIgImage = images[safeCarouselIdx];
  const { text: igFoldedText, truncated: igTruncated } = truncateForFeed(
    caption,
    2,
    Math.max(80, FOLD_LINE_LIMITS.instagram - 18)
  );
  const igHasHiddenHashtags = hashtagsLine.length > 0;
  const igIsFoldable = igTruncated || igHasHiddenHashtags;
  const igShowFolded = !isExpanded && igIsFoldable;
  const { foldBadge: igFoldBadge, cardToggle: igCardToggle } =
    renderFoldBadgeAndToggle(igIsFoldable);

  return (
    <article className="rounded-xl border border-zinc-200 bg-white shadow-xs overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-100 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-pink-600">
            Instagram Preview
          </span>
          <StatusBadge status={post.publishStatus} />
          {igFoldBadge}
        </div>
        <div className="flex items-center gap-1.5">
          {igCardToggle}
          {editButton}
        </div>
      </div>

      {/* IG Header */}
      <div className="px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 p-[2px]">
            <div className="w-full h-full rounded-full bg-zinc-900 text-white flex items-center justify-center text-[9px] font-semibold">
              alt
            </div>
          </div>
          <span className="text-xs font-semibold text-zinc-900">
            alt_design_office
          </span>
        </div>
        <MoreHorizontal className="w-4 h-4 text-zinc-500" />
      </div>

      {/* IG Carousel / Reels Viewer */}
      {currentIgImage?.url && (
        <div className="relative bg-zinc-100 flex items-center justify-center overflow-hidden">
          {isVideoUrl(currentIgImage.url) ? (
            <>
              <span className="absolute top-3 left-3 z-10 px-2 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-semibold tracking-wider">
                REELS
              </span>
              <video
                src={currentIgImage.url}
                controls
                playsInline
                className="w-full max-h-[420px] bg-black"
              />
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentIgImage.url}
              alt={`Instagram slide ${safeCarouselIdx + 1}`}
              className="w-full max-h-[420px] object-contain"
            />
          )}

          {images.length > 1 && (
            <>
              <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-zinc-900/75 text-white text-[11px] font-mono">
                {safeCarouselIdx + 1} / {images.length}
              </span>

              <button
                type="button"
                disabled={safeCarouselIdx === 0}
                onClick={() => setCarouselIdx((i) => Math.max(0, i - 1))}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/85 text-zinc-900 flex items-center justify-center shadow disabled:opacity-30 cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={safeCarouselIdx === images.length - 1}
                onClick={() =>
                  setCarouselIdx((i) => Math.min(images.length - 1, i + 1))
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/85 text-zinc-900 flex items-center justify-center shadow disabled:opacity-30 cursor-pointer"
                aria-label="Next slide"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      )}

      {/* IG Actions + Dots */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-4 text-zinc-800">
          <Heart className="w-5 h-5" />
          <MessageSquare className="w-5 h-5" />
          <Send className="w-5 h-5" />
        </div>

        {images.length > 1 && (
          <div className="flex items-center gap-1">
            {images.map((img, idx) => (
              <span
                key={img.id}
                className={cn(
                  "w-1.5 h-1.5 rounded-full transition-colors",
                  idx === safeCarouselIdx ? "bg-sky-500" : "bg-zinc-300"
                )}
              />
            ))}
          </div>
        )}

        <Bookmark className="w-5 h-5 text-zinc-800" />
      </div>

      {/* IG Caption */}
      <div className="px-4 pb-4 space-y-2 text-[13px] leading-relaxed text-zinc-800">
        <div className="whitespace-pre-wrap break-words">
          <span className="font-semibold text-zinc-900 mr-1.5">
            alt_design_office
          </span>
          {renderRichText(
            igShowFolded ? igFoldedText : caption,
            "text-sky-700"
          )}
          {igShowFolded && (
            <>
              <span className="text-zinc-500">… </span>
              <button
                type="button"
                onClick={toggleExpanded}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                {t("続きを読む", "more")}
              </button>
            </>
          )}
        </div>
        {!igShowFolded && hashtagsLine && (
          <div className="text-xs text-sky-700 break-words">{hashtagsLine}</div>
        )}
        {!igShowFolded && igIsFoldable && (
          <button
            type="button"
            onClick={toggleExpanded}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer"
          >
            {t("折りたたむ", "Show less")}
          </button>
        )}

        {hasRawUrl && (
          <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 mt-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Instagramのキャプション内URLはタップできません（「プロフィールのリンクから」推奨）
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
