-- alt-design-office.tech AI Marketing Content Hub
-- Phase 1 initial schema

create extension if not exists "pgcrypto";

-- Helper trigger for updated_at columns
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. brand_guidelines
create table if not exists public.brand_guidelines (
  id uuid primary key default gen_random_uuid(),
  brand_name text not null default 'alt-design-office.tech',
  brand_description_jp text not null default '',
  core_tone_rules_jp text not null default '',
  ng_words text[] not null default '{}',
  brand_colors jsonb not null default '{"primary":"#18181b","background":"#f4f4f5"}'::jsonb,
  platform_rules jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_brand_guidelines_updated_at on public.brand_guidelines;
create trigger set_brand_guidelines_updated_at
  before update on public.brand_guidelines
  for each row execute function public.handle_updated_at();

-- 2. social_connections (OAuth tokens encrypted at app layer with AES-256-GCM)
create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  platform text not null unique check (platform in ('linkedin', 'x', 'facebook', 'instagram')),
  account_type text not null default 'sandbox' check (account_type in ('personal_test', 'company', 'sandbox')),
  account_name text,
  external_account_id text,
  access_token_enc text,
  refresh_token_enc text,
  expires_at timestamptz,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'expired', 'error')),
  last_checked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_social_connections_updated_at on public.social_connections;
create trigger set_social_connections_updated_at
  before update on public.social_connections
  for each row execute function public.handle_updated_at();

-- 3. campaigns (Content Hub items)
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  raw_brief_jp text not null,
  campaign_goal text,
  target_url text,
  post_type text not null default 'single_image' check (post_type in ('single_image', 'carousel', 'video')),
  output_language text not null default 'auto' check (output_language in ('auto', 'ja', 'th', 'en')),
  status text not null default 'draft' check (status in ('draft', 'generating', 'in_review', 'scheduled', 'publishing', 'published', 'partial_failed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_campaigns_updated_at on public.campaigns;
create trigger set_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.handle_updated_at();

create index if not exists idx_campaigns_status on public.campaigns (status);
create index if not exists idx_campaigns_created_at on public.campaigns (created_at desc);

-- 4. media_assets (Original uploaded files in Cloudflare R2)
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  r2_key text not null,
  mime_type text not null,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort_order integer not null default 0,
  ai_focal_x real not null default 0.5 check (ai_focal_x >= 0 and ai_focal_x <= 1),
  ai_focal_y real not null default 0.5 check (ai_focal_y >= 0 and ai_focal_y <= 1),
  ai_description_jp text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_media_assets_campaign on public.media_assets (campaign_id, sort_order);

-- 5. platform_posts (Up to 4 per campaign)
create table if not exists public.platform_posts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  platform text not null check (platform in ('linkedin', 'x', 'facebook', 'instagram')),
  enabled boolean not null default true,
  generated_caption_jp text not null default '',
  edited_caption_jp text not null default '',
  hashtags text[] not null default '{}',
  scheduled_at timestamptz,
  approved_at timestamptz,
  publish_status text not null default 'pending' check (publish_status in ('pending', 'approved', 'scheduled', 'publishing', 'published', 'failed')),
  external_post_id text,
  external_post_url text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (campaign_id, platform)
);

drop trigger if exists set_platform_posts_updated_at on public.platform_posts;
create trigger set_platform_posts_updated_at
  before update on public.platform_posts
  for each row execute function public.handle_updated_at();

create index if not exists idx_platform_posts_schedule on public.platform_posts (publish_status, scheduled_at);

-- 6. platform_media_variants (Processed media per platform post)
create table if not exists public.platform_media_variants (
  id uuid primary key default gen_random_uuid(),
  platform_post_id uuid not null references public.platform_posts (id) on delete cascade,
  media_asset_id uuid not null references public.media_assets (id) on delete cascade,
  selected boolean not null default true,
  fit_mode text not null default 'smart_crop' check (fit_mode in ('smart_crop', 'blur_pad', 'solid_pad')),
  focal_x real not null default 0.5 check (focal_x >= 0 and focal_x <= 1),
  focal_y real not null default 0.5 check (focal_y >= 0 and focal_y <= 1),
  aspect_ratio text not null,
  processed_r2_key text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (platform_post_id, media_asset_id)
);

drop trigger if exists set_platform_media_variants_updated_at on public.platform_media_variants;
create trigger set_platform_media_variants_updated_at
  before update on public.platform_media_variants
  for each row execute function public.handle_updated_at();

-- 7. publish_logs (Audit trail of immediate & scheduled publish attempts)
create table if not exists public.publish_logs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  campaign_title text not null,
  platform text not null check (platform in ('linkedin', 'x', 'facebook', 'instagram')),
  mode text not null check (mode in ('dry_run', 'live')),
  status text not null check (status in ('published', 'failed')),
  external_post_id text,
  external_post_url text,
  error_message text,
  media_count integer not null default 0,
  executed_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_publish_logs_executed_at on public.publish_logs (executed_at desc);

-- Row Level Security (Internal team with equal permissions)
alter table public.brand_guidelines enable row level security;
alter table public.social_connections enable row level security;
alter table public.campaigns enable row level security;
alter table public.media_assets enable row level security;
alter table public.platform_posts enable row level security;
alter table public.platform_media_variants enable row level security;
alter table public.publish_logs enable row level security;

create policy "Authenticated team full access: brand_guidelines"
  on public.brand_guidelines for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: social_connections"
  on public.social_connections for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: campaigns"
  on public.campaigns for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: media_assets"
  on public.media_assets for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: platform_posts"
  on public.platform_posts for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: platform_media_variants"
  on public.platform_media_variants for all to authenticated using (true) with check (true);
create policy "Authenticated team full access: publish_logs"
  on public.publish_logs for all to authenticated using (true) with check (true);

-- Public Supabase Storage bucket "media" (Free alternative to R2 for IG HTTPS URLs)
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

create policy "Public read access: media bucket"
  on storage.objects for select
  using (bucket_id = 'media');

-- Seed default brand_guidelines row for alt-design-office.tech
insert into public.brand_guidelines (
  id,
  brand_name,
  brand_description_jp,
  core_tone_rules_jp,
  ng_words,
  brand_colors,
  platform_rules
) values (
  '00000000-0000-0000-0000-000000000001',
  'alt-design-office.tech',
  'デジタルプロダクトのUI/UXデザイン、ブランディング、フロントエンド開発を手がけるデザイン＆テクノロジーオフィス。美しさと実用性を両立し、クライアントの課題解決に寄り添うクリエイティブを提供します。',
  '誠実で洗練された言葉遣いを心がけ、過度な誇張表現や煽り文句は使わない。専門用語は分かりやすく噛み砕き、デザインとテクノロジーへの情熱が自然に伝わるトーンを維持する。',
  array['絶対', '業界No.1', '最強', '今すぐ買わないと損', '爆売れ'],
  '{"primary":"#18181b","background":"#f4f4f5"}'::jsonb,
  '{
    "linkedin": {
      "label": "LinkedIn",
      "politenessLevel": "ビジネス・丁寧語（です・ます）",
      "toneInstructionsJp": "プロフェッショナルで信頼感のある語り口。デザインや開発の背景にある思考プロセス、学び、ビジネスへの価値を構造化して伝える。冒頭2〜3行で関心を引くフックを置く。",
      "hashtagMin": 3,
      "hashtagMax": 5,
      "defaultHashtags": ["#UIUX", "#プロダクトデザイン", "#Web開発", "#altdesignoffice"],
      "ctaRuleJp": "記事リンクや問い合わせへの自然な導線、または読者への問いかけで締める。",
      "examplePosts": [
        "UI改善は「見た目を新しくすること」ではなく、ユーザーが迷わず目的を達成できる動線を設計することから始まります。\n\n今回のリニューアルでは、オンボーディング離脱率の原因をヒアリングと行動ログから特定し、情報設計をゼロから見直しました。\n\n皆さんのプロダクトでは、最初に改善したい画面はどこですか？"
      ]
    },
    "x": {
      "label": "X (Twitter)",
      "politenessLevel": "簡潔・スマート（丁寧寄りカジュアル）",
      "toneInstructionsJp": "1投稿1メッセージで短くキレよくまとめる。全角140文字（280ウェイト）以内に必ず収め、適度な改行で視認性を高める。",
      "hashtagMin": 1,
      "hashtagMax": 2,
      "defaultHashtags": ["#デザイン", "#UIUX"],
      "ctaRuleJp": "URLを含める場合は23ウェイトとして計算し、簡潔な一言＋リンクで締める。",
      "examplePosts": [
        "良いUIは説明がいらない。\n\n今回の制作ではボタンの文言と余白を整理しただけで、迷いのない体験に変わりました。\n\n細部の積み重ねが使い心地を決めます。#UIUX"
      ]
    },
    "facebook": {
      "label": "Facebook",
      "politenessLevel": "丁寧＋親しみやすい（です・ます）",
      "toneInstructionsJp": "チームの人柄や制作ストーリーが伝わる温かみのあるトーン。背景や想いを丁寧に紹介し、読み手が気軽に反応できる文章にする。",
      "hashtagMin": 2,
      "hashtagMax": 4,
      "defaultHashtags": ["#altdesignoffice", "#Webデザイン", "#制作実績"],
      "ctaRuleJp": "プロジェクト詳細ページやお問い合わせへのURLを分かりやすく案内する。",
      "examplePosts": [
        "こんにちは、alt-design-office.techです。\n\n新しい制作実績を公開しました。クライアントの皆様と何度も対話を重ね、ブランドらしさと使いやすさを大切にしたサイトに仕上がっています。\n\nぜひ詳細をご覧ください。"
      ]
    },
    "instagram": {
      "label": "Instagram",
      "politenessLevel": "世界観重視・ビジュアルファースト",
      "toneInstructionsJp": "ビジュアルの世界観を引き立てる簡潔で余白のある表現。1行目で興味を引き、箇条書きや改行でリズムよく読ませる。ハッシュタグは日本語と英語を混ぜて末尾にまとめる。",
      "hashtagMin": 5,
      "hashtagMax": 10,
      "defaultHashtags": ["#altdesignoffice", "#uiuxdesign", "#webdesign", "#プロダクトデザイン", "#デザインスタジオ", "#クリエイティブ"],
      "ctaRuleJp": "キャプション内のURLはタップできないため、「詳細はプロフィールのリンクからご覧ください。」のように誘導する。",
      "examplePosts": [
        "静かな余白が、情報の輪郭をつくる。\n\n最新プロダクトのUIコンセプト。\n視線誘導とタイポグラフィのバランスにこだわりました。\n\n詳細はプロフィールのリンクから。"
      ]
    }
  }'::jsonb
)
on conflict (id) do nothing;
