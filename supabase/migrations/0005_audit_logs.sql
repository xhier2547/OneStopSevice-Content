create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null default 'team',
  action text not null,
  target_type text not null,
  target_id text,
  summary text not null,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);
alter table public.audit_logs enable row level security;
drop policy if exists "Authenticated team full access: audit_logs" on public.audit_logs;
create policy "Authenticated team full access: audit_logs"
  on public.audit_logs for all to authenticated using (true) with check (true);
