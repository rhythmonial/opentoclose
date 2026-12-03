-- Contacts get where they came from (sources: SmartSuite, Stripe,
-- Pipedrive, WordPress, ...), the states they work in and the tools they
-- use. Tags are left for what they did (otc-setup, membership, coaching...).
alter table public.email_contacts
  add column sources text[] not null default '{}',
  add column states text[] not null default '{}',
  add column tools text[] not null default '{}';

-- Contacts linked by hand (the same person under two emails when their
-- names differ, or anyone Josie wants connected). Same-name and same-team
-- (email domain) connections are worked out on the page.
create table public.email_contact_links (
  a uuid not null references public.email_contacts(id) on delete cascade,
  b uuid not null references public.email_contacts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
alter table public.email_contact_links enable row level security;
create policy email_contact_links_staff on public.email_contact_links for all using (is_staff()) with check (is_staff());

-- Old source tags become sources; Stripe purchases keep what was bought as
-- a tag.
update public.email_contacts set
  sources = array(select distinct s from unnest(sources || array_remove(array[
    case when 'smartsuite' = any(tags) then 'SmartSuite' end,
    case when 'pipedrive' = any(tags) then 'Pipedrive' end,
    case when 'wordpress' = any(tags) then 'WordPress' end,
    case when tags && array['stpmemberpress', 'stpsetup'] then 'Stripe' end
  ], null)) s),
  tags = array(select distinct t from unnest(
    array(select t2 from unnest(tags) t2 where t2 not in ('smartsuite', 'pipedrive', 'wordpress', 'stpmemberpress', 'stpsetup'))
    || array_remove(array[
      case when 'stpmemberpress' = any(tags) then 'membership' end,
      case when 'stpsetup' = any(tags) then 'otc-setup' end
    ], null)) t),
  updated_at = now()
where tags && array['smartsuite', 'pipedrive', 'wordpress', 'stpmemberpress', 'stpsetup'];

-- Import: rows can also carry sources, states, tools and notes. For anyone
-- already on the list these are added to what's there (notes only fill in
-- when they have none).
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
    if st not in ('subscriber', 'lead', 'past_client', 'client') then st := 'subscriber'; end if;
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
        stage = case when public.contact_stage_rank(st) > public.contact_stage_rank(stage) then st else stage end,
        updated_at = now()
      where id = existing.id;
      updated := updated + 1;
    else
      insert into public.email_contacts (email, first_name, last_name, company, phone, notes, tags, sources, states, tools, source, stage)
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
        'import',
        st
      );
      added := added + 1;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'skipped', skipped);
end;
$$;
