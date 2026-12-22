-- Per-Platform Context / Angle Overrides + Japanese Review & Approval Workflow
alter table public.campaigns
  add column if not exists platform_angles jsonb not null default '{}'::jsonb;

alter table public.platform_posts
  add column if not exists review_notes text;

alter table public.platform_posts
  add column if not exists approved_by text;
