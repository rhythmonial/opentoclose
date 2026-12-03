-- Adding a tag moves a contact's stage up to match: a purchase tag
-- (otc-setup, membership, coaching, course, trello-setup, airtable-setup)
-- makes them a past client, live-event or lead makes them a lead. Only
-- when tags change, so a stage picked by hand stays; never moves down.
create or replace function public.contact_stage_from_tags()
returns trigger language plpgsql as $$
declare
  target text;
begin
  if tg_op = 'UPDATE' and new.tags is not distinct from old.tags then
    return new;
  end if;
  target := case
    when new.tags && array['otc-setup', 'membership', 'coaching', 'course', 'trello-setup', 'airtable-setup'] then 'past_client'
    when new.tags && array['live-event', 'lead'] then 'lead'
  end;
  if target is not null and public.contact_stage_rank(target) > public.contact_stage_rank(new.stage) then
    new.stage := target;
  end if;
  return new;
end;
$$;
drop trigger if exists email_contacts_stage_from_tags on public.email_contacts;
create trigger email_contacts_stage_from_tags before insert or update of tags on public.email_contacts
  for each row execute function public.contact_stage_from_tags();

-- Fix anyone whose tags were added without their stage following.
update public.email_contacts set stage = 'past_client', updated_at = now()
  where tags && array['otc-setup', 'membership', 'coaching', 'course', 'trello-setup', 'airtable-setup']
    and stage in ('subscriber', 'lead');
update public.email_contacts set stage = 'lead', updated_at = now()
  where tags && array['live-event', 'lead'] and stage = 'subscriber';
