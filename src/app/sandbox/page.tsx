import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PLATFORMS, type Platform } from "@/types/domain";
import { listCampaigns } from "@/lib/campaign-store";
import { getMediaUrl } from "@/lib/storage";
import {
  SandboxFeed,
  type SandboxFeedItem,
} from "@/components/sandbox/sandbox-feed";
import { BilingualText } from "@/components/i18n/language-provider";

async function SandboxFeedContent(props: {
  searchParams: Promise<{ platform?: string }>;
}) {
  const [bundles, query] = await Promise.all([
    listCampaigns(),
    props.searchParams,
  ]);

  const items: SandboxFeedItem[] = [];
  for (const bundle of bundles) {
    for (const post of bundle.platformPosts) {
      if (post.publishStatus !== "published") continue;
      const variants = bundle.mediaVariants
        .filter((v) => v.platformPostId === post.id)
        .map((v) => ({
          ...v,
          url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
        }));
      items.push({
        campaignId: bundle.campaign.id,
        campaignTitle: bundle.campaign.title,
        post,
        variants,
        publishedAt: post.updatedAt,
      });
    }
  }

  items.sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  const initialPlatform: Platform | "all" = PLATFORMS.includes(
    query.platform as Platform
  )
    ? (query.platform as Platform)
    : "all";

  return <SandboxFeed items={items} initialPlatform={initialPlatform} />;
}

export default function SandboxPage(props: {
  searchParams: Promise<{ platform?: string }>;
}) {
  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-zinc-200 pb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <BilingualText ja="Dashboard に戻る" en="Back to Dashboard" />
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Sandbox Feed
          </h1>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
            <BilingualText ja="Dry-Run 公開先プレビュー" en="Dry-Run Feed Preview" />
          </span>
        </div>
        <p className="text-sm text-zinc-600 max-w-2xl">
          <BilingualText
            ja="Dry-Run モードで公開した投稿が、4つのSNSフィード上にどのように表示されるかまとめて確認できます。"
            en="Inspect every Dry-Run published post across LinkedIn, X, Facebook, and Instagram feeds."
          />
        </p>
      </header>

      <Suspense
        fallback={
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
            Sandbox Feed を読み込み中です...
          </div>
        }
      >
        <SandboxFeedContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
