-- Events: registrants are tagged "Event: <title>" (so a campaign can go to
-- them), each event keeps the campaign made when its date is chosen, and
-- renaming an event renames its tag on contacts and campaigns.
alter table public.events add column campaign_id uuid references public.email_campaigns(id) on delete set null;

create or replace function public.event_registration_to_email_contact()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  tag text := 'Event: ' || (select title from public.events where id = new.event_id);
begin
  insert into public.email_contacts (email, first_name, last_name, source, sources, tags, stage)
  values (lower(btrim(new.email)), nullif(btrim(new.first_name), ''), nullif(btrim(new.last_name), ''),
          'site', array[tag], array[tag], 'lead')
  on conflict (lower(email)) do update
    set sources = case when tag = any(public.email_contacts.sources) then public.email_contacts.sources
                       else array_append(public.email_contacts.sources, tag) end,
        tags = case when tag = any(public.email_contacts.tags) then public.email_contacts.tags
                    else array_append(public.email_contacts.tags, tag) end,
        first_name = coalesce(public.email_contacts.first_name, excluded.first_name),
        last_name = coalesce(public.email_contacts.last_name, excluded.last_name),
        stage = case when public.contact_stage_rank(public.email_contacts.stage) < 1 then 'lead'
                     else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;

create or replace function public.event_title_renames_tag()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  old_tag text := 'Event: ' || old.title;
  new_tag text := 'Event: ' || new.title;
begin
  update public.email_contacts
    set tags = array_replace(tags, old_tag, new_tag), sources = array_replace(sources, old_tag, new_tag)
    where old_tag = any(tags) or old_tag = any(sources);
  update public.email_campaigns set tags = array_replace(tags, old_tag, new_tag)
    where old_tag = any(tags) and status in ('draft', 'scheduled');
  return new;
end;
$$;
create trigger events_title_renames_tag
  after update of title on public.events
  for each row when (old.title is distinct from new.title)
  execute function public.event_title_renames_tag();
