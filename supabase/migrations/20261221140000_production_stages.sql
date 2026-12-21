-- Production stages: Idea, Planning, Prepping, Finalizing, Posted; plus a
-- script and the date it's meant to go out.
alter table public.social_videos drop constraint social_videos_status_check;
update public.social_videos set status = case status
  when 'scripted' then 'planning' when 'filmed' then 'prepping' when 'edited' then 'prepping'
  when 'ready' then 'finalizing' else status end;
alter table public.social_videos add constraint social_videos_status_check
  check (status in ('idea','planning','prepping','finalizing','posted'));
alter table public.social_videos add column if not exists script text;
alter table public.social_videos add column if not exists posting_date date;
