import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PLATFORMS, type Platform } from "@/types/domain";
import { getCampaignById } from "@/lib/campaign-store";
import { getNdaRestrictedTerms } from "@/lib/knowledge-store";
import { listConnections, toSafeConnection } from "@/lib/publish-store";
import { getMediaUrl } from "@/lib/storage";
import { ReviewStudio } from "@/components/campaigns/review-studio";

async function CampaignDetailContent(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ platform?: string }>;
}) {
  const [{ id }, query, allConnections, ndaTerms] = await Promise.all([
    props.params,
    props.searchParams,
    listConnections(),
    getNdaRestrictedTerms(),
  ]);
  const bundle = await getCampaignById(id);

  if (!bundle) {
    notFound();
  }

  const requestedPlatform = query.platform;
  const initialPlatform: Platform | undefined = PLATFORMS.includes(
    requestedPlatform as Platform
  )
    ? (requestedPlatform as Platform)
    : undefined;

  return (
    <ReviewStudio
      initialPlatform={initialPlatform}
      connections={allConnections.map(toSafeConnection)}
      initialNdaTerms={ndaTerms}
      initialData={{
        campaign: bundle.campaign,
        platformPosts: bundle.platformPosts,
        mediaAssets: bundle.mediaAssets.map((a) => ({
          ...a,
          url: getMediaUrl(a.r2Key),
        })),
        mediaVariants: bundle.mediaVariants.map((v) => ({
          ...v,
          url: v.processedR2Key ? getMediaUrl(v.processedR2Key) : null,
        })),
      }}
    />
  );
}

export default function CampaignDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ platform?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
          キャンペーンを読み込み中です...
        </div>
      }
    >
      <CampaignDetailContent
        params={props.params}
        searchParams={props.searchParams}
      />
    </Suspense>
  );
}
