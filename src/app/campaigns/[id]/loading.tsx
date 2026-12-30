export default function CampaignDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading campaign">
      <div className="space-y-2 border-b border-zinc-200 pb-5">
        <div className="h-3 w-28 rounded bg-zinc-200" />
        <div className="h-7 w-72 rounded bg-zinc-200" />
        <div className="h-3 w-96 max-w-full rounded bg-zinc-200" />
      </div>

      <div className="flex gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-9 w-28 rounded-lg bg-zinc-200" />
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="h-[460px] rounded-xl border border-zinc-200 bg-white" />
        <div className="h-[460px] rounded-xl border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}
