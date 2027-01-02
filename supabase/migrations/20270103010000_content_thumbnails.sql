-- A thumbnail for a Creation item, shown on its Resource Center entry.
alter table public.social_videos add column if not exists thumbnail_url text;
alter table public.resource_items add column if not exists thumbnail_url text;
