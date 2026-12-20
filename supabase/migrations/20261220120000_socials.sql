-- Socials: the video library (ideas through posted), where each video was
-- posted (one row per platform, with its numbers), and the Facebook group's
-- daily activity log.
create table public.social_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  status text not null default 'idea' check (status in ('idea','scripted','filmed','edited','ready','posted')),
  topic text,
  hook text,
  caption text,
  notes text,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.social_videos(id) on delete cascade,
  platform text not null check (platform in ('youtube','facebook','instagram')),
  post_url text,
  planned_date date,
  posted_date date,
  views integer not null default 0,
  likes integer not null default 0,
  comments integer not null default 0,
  shares integer not null default 0,
  clicks integer not null default 0,
  stats_updated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (video_id, platform)
);
create table public.social_group_log (
  id uuid primary key default gen_random_uuid(),
  log_date date not null unique,
  posts_made integer not null default 0,
  replies integer not null default 0,
  new_members integer not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
alter table public.social_videos enable row level security;
alter table public.social_posts enable row level security;
alter table public.social_group_log enable row level security;
create policy social_videos_staff on public.social_videos for all using (is_staff()) with check (is_staff());
create policy social_posts_staff on public.social_posts for all using (is_staff()) with check (is_staff());
create policy social_group_log_staff on public.social_group_log for all using (is_staff()) with check (is_staff());
