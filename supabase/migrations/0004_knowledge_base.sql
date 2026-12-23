-- Phase 6.1 & 7.3 foundation: Knowledge Base & Media-Safe / NDA Classification
create table if not exists public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('marketing_playbook', 'jp_glossary', 'case_study', 'client_nda')),
  classification text not null default 'approved_for_media' check (classification in ('approved_for_media', 'internal', 'nda_confidential')),
  content text not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_knowledge_items_class_cat
  on public.knowledge_items (classification, category);

drop trigger if exists set_knowledge_items_updated_at on public.knowledge_items;
create trigger set_knowledge_items_updated_at
  before update on public.knowledge_items
  for each row execute function public.handle_updated_at();

alter table public.knowledge_items enable row level security;

drop policy if exists "Authenticated team full access: knowledge_items" on public.knowledge_items;
create policy "Authenticated team full access: knowledge_items"
  on public.knowledge_items for all to authenticated using (true) with check (true);
