-- Archived stage: set by hand, and nothing moves a contact out of it on
-- its own (its rank is above every other, so promotions and imports skip
-- it). Campaigns leave archived contacts out unless picked.
alter table public.email_contacts drop constraint if exists email_contacts_stage_check;
alter table public.email_contacts add constraint email_contacts_stage_check
  check (stage in ('subscriber', 'lead', 'past_client', 'client', 'archived'));

create or replace function public.contact_stage_rank(s text)
returns int
language sql
immutable
as $$
  select case s when 'subscriber' then 0 when 'lead' then 1 when 'past_client' then 2 when 'client' then 3
                when 'archived' then 99 else 0 end;
$$;

-- Imports (the lists a contact came in on) are kept apart from tags and
-- can't be changed.
alter table public.email_contacts add column imports text[] not null default '{}';

-- Tags are only what they did: import list names move to imports, and what
-- they signed up for on the site moves to sources.
create or replace function public.signup_source(tag text)
returns text
language sql
immutable
as $$
  select case tag
    when 'site-audit' then 'Audit request'
    when 'site-signup' then 'Site sign-up'
    when 'site-founding' then 'Founding offer'
    when 'site-request_info' then 'Pricing info request'
    when 'site-manual' then 'Added by hand'
    when 'alumni-early-access' then 'Alumni early access'
    when 'consultant' then 'Consultant early access'
    else 'Site: ' || substr(tag, 6) end;
$$;

update public.email_contacts set
  imports = array(select distinct substr(t, 8) from unnest(tags) t where t like 'import-%'),
  sources = array(select distinct s from unnest(sources || array(
    select public.signup_source(t) from unnest(tags) t
    where t like 'site-%' or t in ('alumni-early-access', 'consultant'))) s),
  tags = array(select t from unnest(tags) t
    where t not like 'import-%' and t not like 'site-%' and t not in ('alumni-early-access', 'consultant')),
  updated_at = now()
where exists (select 1 from unnest(tags) t
  where t like 'import-%' or t like 'site-%' or t in ('alumni-early-access', 'consultant'));

-- Only "lead" and/or "live-event": they're leads, and "lead" stops being a
-- tag for them.
update public.email_contacts set
  stage = 'lead',
  tags = array_remove(tags, 'lead'),
  updated_at = now()
where cardinality(tags) > 0 and tags <@ array['lead', 'live-event'] and stage <> 'archived';

-- Site sign-ups, audit requests and program registrations record what they
-- signed up for as a source.
create or replace function public.lead_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  src text := public.signup_source('site-' || coalesce(nullif(new.source, ''), 'lead'));
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;
  insert into public.email_contacts (email, first_name, last_name, phone, source, lead_id, sources, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    'site',
    new.id,
    array[src],
    'lead'
  )
  on conflict (lower(email)) do update set
    lead_id = coalesce(public.email_contacts.lead_id, excluded.lead_id),
    sources = case when src = any(public.email_contacts.sources) then public.email_contacts.sources
                   else array_append(public.email_contacts.sources, src) end,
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
  insert into public.email_contacts (email, first_name, last_name, phone, company, source, sources, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    nullif(btrim(new.team_name), ''),
    'site',
    array['Audit request'],
    target
  )
  on conflict (lower(email)) do update
    set sources = case when 'Audit request' = any(public.email_contacts.sources) then public.email_contacts.sources
                       else array_append(public.email_contacts.sources, 'Audit request') end,
        stage = case when public.contact_stage_rank(target) > public.contact_stage_rank(public.email_contacts.stage)
                     then target else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;

create or replace function public.program_signup_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  src text := case new.program when 'alumni' then 'Alumni early access' else 'Consultant early access' end;
begin
  insert into public.email_contacts (email, first_name, last_name, phone, company, source, sources, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    nullif(btrim(new.phone), ''),
    nullif(btrim(new.company), ''),
    'site',
    array[src],
    'lead'
  )
  on conflict (lower(email)) do update
    set sources = case when src = any(public.email_contacts.sources) then public.email_contacts.sources
                       else array_append(public.email_contacts.sources, src) end,
        company = coalesce(public.email_contacts.company, excluded.company),
        phone = coalesce(public.email_contacts.phone, excluded.phone),
        stage = case when public.contact_stage_rank(public.email_contacts.stage) < 1 then 'lead'
                     else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;

-- Import: the list's name goes to imports (not tags).
drop function if exists public.email_contacts_import(jsonb, text[]);
create function public.email_contacts_import(rows jsonb, add_tags text[], add_imports text[] default '{}')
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
  row_sources text[];
  row_states text[];
  row_tools text[];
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
    if st not in ('subscriber', 'lead', 'past_client', 'client', 'archived') then st := 'subscriber'; end if;
    row_tags := add_tags || coalesce(array(select jsonb_array_elements_text(r->'tags')), '{}');
    row_sources := coalesce(array(select jsonb_array_elements_text(r->'sources')), '{}');
    row_states := coalesce(array(select jsonb_array_elements_text(r->'states')), '{}');
    row_tools := coalesce(array(select jsonb_array_elements_text(r->'tools')), '{}');
    select * into existing from public.email_contacts where lower(email) = e;
    if found then
      update public.email_contacts set
        first_name = coalesce(first_name, nullif(btrim(r->>'first_name'), '')),
        last_name = coalesce(last_name, nullif(btrim(r->>'last_name'), '')),
        company = coalesce(company, nullif(btrim(r->>'company'), '')),
        phone = coalesce(phone, nullif(btrim(r->>'phone'), '')),
        notes = coalesce(notes, nullif(btrim(r->>'notes'), '')),
        tags = (select coalesce(array_agg(distinct t), '{}') from unnest(tags || row_tags) t where t <> ''),
        sources = (select coalesce(array_agg(distinct t), '{}') from unnest(sources || row_sources) t where t <> ''),
        states = (select coalesce(array_agg(distinct t), '{}') from unnest(states || row_states) t where t <> ''),
        tools = (select coalesce(array_agg(distinct t), '{}') from unnest(tools || row_tools) t where t <> ''),
        imports = (select coalesce(array_agg(distinct t), '{}') from unnest(imports || add_imports) t where t <> ''),
        stage = case when public.contact_stage_rank(st) > public.contact_stage_rank(stage) then st else stage end,
        updated_at = now()
      where id = existing.id;
      updated := updated + 1;
    else
      insert into public.email_contacts (email, first_name, last_name, company, phone, notes, tags, sources, states, tools, imports, source, stage)
      values (
        e,
        nullif(btrim(r->>'first_name'), ''),
        nullif(btrim(r->>'last_name'), ''),
        nullif(btrim(r->>'company'), ''),
        nullif(btrim(r->>'phone'), ''),
        nullif(btrim(r->>'notes'), ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(row_tags) t where t <> ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(row_sources) t where t <> ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(row_states) t where t <> ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(row_tools) t where t <> ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(add_imports) t where t <> ''),
        'import',
        st
      );
      added := added + 1;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'skipped', skipped);
end;
$$;
