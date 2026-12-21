-- Sources: an entry found after a source's first check is new until the
-- Sources tab is opened (it shows a bubble in the menu), and a deleted entry
-- moves to Deleted and is never added again.
alter table public.idea_source_entries add column if not exists is_new boolean not null default false;
alter table public.idea_source_entries add column if not exists dismissed_at timestamptz;
create index if not exists idea_source_entries_new on public.idea_source_entries (is_new) where is_new;
