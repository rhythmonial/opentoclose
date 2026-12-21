-- Resources > Sources: pages to get content ideas from. A watched source is
-- checked daily, and each new entry on it becomes a Production idea.
create table if not exists public.idea_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  notes text,
  watch boolean not null default false,
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

-- Every entry seen on a source, so each one is only added once.
create table if not exists public.idea_source_entries (
  source_id uuid not null references public.idea_sources(id) on delete cascade,
  entry_key text not null,
  title text not null,
  link text,
  summary text,
  entry_date date,
  video_id uuid references public.social_videos(id) on delete set null,
  seen_at timestamptz not null default now(),
  primary key (source_id, entry_key)
);

alter table public.idea_sources enable row level security;
alter table public.idea_source_entries enable row level security;
create policy idea_sources_staff on public.idea_sources for all using (is_staff()) with check (is_staff());
create policy idea_source_entries_staff on public.idea_source_entries for all using (is_staff()) with check (is_staff());
