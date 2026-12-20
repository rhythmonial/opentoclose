-- Socials, part 2: saved captions and hashtag sets, Facebook group members to
-- follow up with, and which post a lead came from.
create table public.social_snippets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('caption','hashtags')),
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create table public.social_group_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  profile_url text,
  note text,
  status text not null default 'to_follow_up' check (status in ('to_follow_up','followed_up','lead')),
  lead_id uuid references public.leads(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.leads add column if not exists social_post_id uuid references public.social_posts(id) on delete set null;
alter table public.social_snippets enable row level security;
alter table public.social_group_members enable row level security;
create policy social_snippets_staff on public.social_snippets for all using (is_staff()) with check (is_staff());
create policy social_group_members_staff on public.social_group_members for all using (is_staff()) with check (is_staff());
