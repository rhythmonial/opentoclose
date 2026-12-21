-- Production > Planning: the post's call to action (one of the services or
-- one written by hand).
alter table public.social_videos add column if not exists cta text;
