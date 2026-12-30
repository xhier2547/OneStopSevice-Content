export default function DashboardLoading() {
  return (
    <div className="space-y-8 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2 border-b border-zinc-200 pb-6">
        <div className="h-3 w-32 rounded bg-zinc-200" />
        <div className="h-7 w-64 rounded bg-zinc-200" />
        <div className="h-4 w-full max-w-xl rounded bg-zinc-200" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3">
            <div className="h-3 w-20 rounded bg-zinc-200" />
            <div className="h-7 w-12 rounded bg-zinc-200" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-zinc-200" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg bg-zinc-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
