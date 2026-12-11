-- Every open and click is counted (not just the first), for the Activity
-- column on Contacts.
alter table public.email_sends
  add column open_count integer not null default 0,
  add column click_count integer not null default 0;
update public.email_sends set
  open_count = case when opened_at is not null then 1 else 0 end,
  click_count = case when clicked_at is not null then 1 else 0 end;
create index email_sends_contact_idx on public.email_sends (contact_id);

-- One open or click from Amazon: counted, and the first one's time kept
-- (a click also means it was opened).
create or replace function public.bump_email_send(p_id uuid, p_click boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.email_sends set
    open_count = open_count + case when p_click then 0 else 1 end,
    click_count = click_count + case when p_click then 1 else 0 end,
    opened_at = coalesce(opened_at, now()),
    clicked_at = case when p_click then coalesce(clicked_at, now()) else clicked_at end
  where id = p_id;
$$;
revoke all on function public.bump_email_send(uuid, boolean) from public, anon, authenticated;
