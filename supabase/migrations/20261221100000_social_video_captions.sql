-- Captions and hashtags are picked per video (from ones used before) instead
-- of kept in a separate library. The old single caption becomes the first
-- caption.
alter table public.social_videos add column if not exists captions text[] not null default '{}';
alter table public.social_videos add column if not exists hashtags text[] not null default '{}';
update public.social_videos set captions = array[caption] where caption is not null and btrim(caption) <> '' and captions = '{}';
