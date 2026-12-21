-- Production: a Posting stage (getting it out) before Posted (a record of
-- where it went).
alter table public.social_videos drop constraint if exists social_videos_status_check;
alter table public.social_videos add constraint social_videos_status_check
  check (status in ('idea','planning','prepping','finalizing','posting','posted'));

-- Custom resources are for contacts picked from Contacts (any number). Each
-- one's email is copied in, and a signed-in person sees the resource when
-- their login email is one of them. (client_account_id was never used.)
drop policy if exists resource_items_read on public.resource_items;
alter table public.resource_items drop constraint if exists resource_items_custom_client;
alter table public.resource_items drop column if exists client_account_id;
alter table public.resource_items add column if not exists contact_ids uuid[] not null default '{}';
alter table public.resource_items add column if not exists viewer_emails text[] not null default '{}';
alter table public.resource_items add constraint resource_items_custom_viewers
  check (category <> 'custom' or cardinality(viewer_emails) > 0);
create policy resource_items_read on public.resource_items
  for select to authenticated
  using (
    category <> 'custom'
    or is_staff()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = any (viewer_emails)
  );
