-- Priority 4: Live Engagement Analytics table
create table if not exists public.post_metrics (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  campaign_title text not null,
  platform text not null check (platform in ('linkedin', 'x', 'facebook', 'instagram')),
  external_post_id text not null,
  external_post_url text,
  caption_preview text not null default '',
  likes integer not null default 0,
  comments integer not null default 0,
  shares integer not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  engagement_rate real,
  source text not null default 'live_api',
  error_message text,
  synced_at timestamptz not null default timezone('utc', now()),
  unique (platform, external_post_id)
);

create index if not exists idx_post_metrics_synced_at on public.post_metrics (synced_at desc);

alter table public.post_metrics enable row level security;

create policy "Authenticated team full access: post_metrics"
  on public.post_metrics for all to authenticated using (true) with check (true);
