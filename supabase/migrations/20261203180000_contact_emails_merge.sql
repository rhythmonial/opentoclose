-- A contact can have more than one email: "email" is the primary (the one
-- campaigns go to) and "emails" holds the others.
alter table public.email_contacts add column emails text[] not null default '{}';

-- A teammate removed by hand ("none") stays off the team even when their
-- email domain matches.
alter table public.email_contact_links drop constraint if exists email_contact_links_kind_check;
alter table public.email_contact_links add constraint email_contact_links_kind_check check (kind in ('person', 'team', 'none'));

-- Merges one contact into another: its emails become the other's extra
-- emails, lists are combined, blanks filled in, the higher stage kept, its
-- sends and connections moved over, then it's deleted.
create or replace function public.merge_email_contacts(keep uuid, other uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  k public.email_contacts%rowtype;
  o public.email_contacts%rowtype;
begin
  if keep = other then return; end if;
  select * into k from public.email_contacts where id = keep;
  select * into o from public.email_contacts where id = other;
  if k.id is null or o.id is null then raise exception 'Contact not found'; end if;
  update public.email_contacts set
    emails = array(select distinct x from unnest(k.emails || o.email || o.emails) x where lower(x) <> lower(k.email)),
    first_name = coalesce(k.first_name, o.first_name),
    last_name = coalesce(k.last_name, o.last_name),
    company = coalesce(k.company, o.company),
    phone = coalesce(k.phone, o.phone),
    notes = case when k.notes is null then o.notes when o.notes is null or o.notes = k.notes then k.notes else k.notes || E'\n\n' || o.notes end,
    tags = array(select distinct x from unnest(k.tags || o.tags) x),
    sources = array(select distinct x from unnest(k.sources || o.sources) x),
    states = array(select distinct x from unnest(k.states || o.states) x),
    tools = array(select distinct x from unnest(k.tools || o.tools) x),
    imports = array(select distinct x from unnest(k.imports || o.imports) x),
    stage = case when public.contact_stage_rank(o.stage) > public.contact_stage_rank(k.stage) and o.stage <> 'archived' then o.stage else k.stage end,
    lead_id = coalesce(k.lead_id, o.lead_id),
    created_at = least(k.created_at, o.created_at),
    updated_at = now()
  where id = keep;
  update public.email_sends set contact_id = keep where contact_id = other;
  delete from public.email_contact_links where (a = other and b = keep) or (a = keep and b = other);
  insert into public.email_contact_links (a, b, kind)
    select least(keep, case when a = other then b else a end), greatest(keep, case when a = other then b else a end), kind
    from public.email_contact_links where a = other or b = other
    on conflict (a, b) do nothing;
  delete from public.email_contact_links where a = other or b = other;
  delete from public.email_contacts where id = other;
end;
$$;

-- The same-person links made so far become one contact each (the one
-- further along keeps its email as the primary).
do $$
declare
  l record;
  ka uuid;
  kb uuid;
begin
  for l in select a, b from public.email_contact_links where kind = 'person' loop
    select id into ka from public.email_contacts where id = l.a;
    select id into kb from public.email_contacts where id = l.b;
    if ka is null or kb is null then continue; end if;
    if (select public.contact_stage_rank(stage) from public.email_contacts where id = l.b)
       > (select public.contact_stage_rank(stage) from public.email_contacts where id = l.a) then
      perform public.merge_email_contacts(l.b, l.a);
    else
      perform public.merge_email_contacts(l.a, l.b);
    end if;
  end loop;
end;
$$;
delete from public.email_contact_links where kind = 'person';

-- Everyone Josie has spoken to is at least a lead: nobody is "New".
update public.email_contacts set stage = 'lead', updated_at = now() where stage = 'subscriber';

-- Imports match a contact by any of their emails.
create or replace function public.email_contacts_import(rows jsonb, add_tags text[], add_imports text[] default '{}')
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
    select * into existing from public.email_contacts where lower(email) = e or e = any(emails) limit 1;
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
