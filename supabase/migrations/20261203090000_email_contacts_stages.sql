-- Contacts: everyone on the list has a stage. Subscriber (on the list),
-- lead (engaged), client (paying now) or past client. Stages move up on
-- their own (never down); staff can set any stage by hand.
alter table public.email_contacts
  add column stage text not null default 'subscriber'
  check (stage in ('subscriber', 'lead', 'past_client', 'client'));

create or replace function public.contact_stage_rank(s text)
returns int
language sql
immutable
as $$
  select case s when 'subscriber' then 0 when 'lead' then 1 when 'past_client' then 2 when 'client' then 3 else 0 end;
$$;

-- Moves a contact up to `new_stage` if that's higher than where they are.
create or replace function public.promote_contact(contact uuid, new_stage text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.email_contacts
  set stage = new_stage, updated_at = now()
  where id = contact and public.contact_stage_rank(new_stage) > public.contact_stage_rank(stage);
$$;
revoke all on function public.promote_contact(uuid, text) from public, anon, authenticated;

-- Engagement: a click, or opening two or more campaigns, makes them a lead.
create or replace function public.email_send_engagement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.contact_id is null then
    return new;
  end if;
  if new.clicked_at is not null and old.clicked_at is null then
    perform public.promote_contact(new.contact_id, 'lead');
  elsif new.opened_at is not null and old.opened_at is null then
    if (select count(*) from public.email_sends where contact_id = new.contact_id and opened_at is not null) >= 2 then
      perform public.promote_contact(new.contact_id, 'lead');
    end if;
  end if;
  return new;
end;
$$;
create trigger email_sends_engagement after update of opened_at, clicked_at on public.email_sends
  for each row execute function public.email_send_engagement();

-- Site sign-ups, bookings and audit requests are leads; a paid audit makes
-- them a client.
create or replace function public.lead_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;
  insert into public.email_contacts (email, first_name, last_name, phone, source, lead_id, tags, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    'site',
    new.id,
    array['site-' || coalesce(nullif(new.source, ''), 'lead')],
    'lead'
  )
  on conflict (lower(email)) do update set lead_id = coalesce(public.email_contacts.lead_id, excluded.lead_id),
    stage = case when public.contact_stage_rank(public.email_contacts.stage) < 1 then 'lead' else public.email_contacts.stage end;
  return new;
end;
$$;

create or replace function public.audit_request_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target text := case when new.paid_at is not null then 'client' else 'lead' end;
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;
  insert into public.email_contacts (email, first_name, last_name, phone, company, source, tags, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    nullif(btrim(new.team_name), ''),
    'site',
    array['site-audit'],
    target
  )
  on conflict (lower(email)) do update
    set tags = case when 'site-audit' = any(public.email_contacts.tags) then public.email_contacts.tags
                    else array_append(public.email_contacts.tags, 'site-audit') end,
        stage = case when public.contact_stage_rank(target) > public.contact_stage_rank(public.email_contacts.stage)
                     then target else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;
drop trigger if exists audit_requests_to_email_contacts on public.audit_requests;
create trigger audit_requests_to_email_contacts after insert or update of paid_at on public.audit_requests
  for each row execute function public.audit_request_to_email_contact();

-- Who's already there.
update public.email_contacts set stage = 'lead' where source = 'site';
update public.email_contacts c set stage = 'client'
  from public.audit_requests a
  where lower(btrim(a.email)) = lower(c.email) and a.paid_at is not null;

-- Import: rows can carry their own stage and tags.
create or replace function public.email_contacts_import(rows jsonb, add_tags text[])
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  r jsonb;
  e text;
  st text;
  row_tags text[];
  added int := 0;
  updated int := 0;
  skipped int := 0;
  existing public.email_contacts%rowtype;
begin
  for r in select * from jsonb_array_elements(rows) loop
    e := lower(btrim(coalesce(r->>'email', '')));
    if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      skipped := skipped + 1;
      continue;
    end if;
    st := coalesce(nullif(r->>'stage', ''), 'subscriber');
    if st not in ('subscriber', 'lead', 'past_client', 'client') then st := 'subscriber'; end if;
    row_tags := add_tags || coalesce(array(select jsonb_array_elements_text(r->'tags')), '{}');
    select * into existing from public.email_contacts where lower(email) = e;
    if found then
      update public.email_contacts set
        first_name = coalesce(first_name, nullif(btrim(r->>'first_name'), '')),
        last_name = coalesce(last_name, nullif(btrim(r->>'last_name'), '')),
        company = coalesce(company, nullif(btrim(r->>'company'), '')),
        phone = coalesce(phone, nullif(btrim(r->>'phone'), '')),
        tags = (select coalesce(array_agg(distinct t), '{}') from unnest(tags || row_tags) t where t <> ''),
        stage = case when public.contact_stage_rank(st) > public.contact_stage_rank(stage) then st else stage end,
        updated_at = now()
      where id = existing.id;
      updated := updated + 1;
    else
      insert into public.email_contacts (email, first_name, last_name, company, phone, tags, source, stage)
      values (
        e,
        nullif(btrim(r->>'first_name'), ''),
        nullif(btrim(r->>'last_name'), ''),
        nullif(btrim(r->>'company'), ''),
        nullif(btrim(r->>'phone'), ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(row_tags) t where t <> ''),
        'import',
        st
      );
      added := added + 1;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'skipped', skipped);
end;
$$;
