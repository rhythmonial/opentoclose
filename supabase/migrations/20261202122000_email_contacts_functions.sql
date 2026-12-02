-- Leads tab helpers (run as the signed-in staff member, so RLS applies).

-- Import: adds new contacts and fills in missing details on existing ones,
-- adding `add_tags` to all of them. Never resubscribes anyone.
create or replace function public.email_contacts_import(rows jsonb, add_tags text[])
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  r jsonb;
  e text;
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
    select * into existing from public.email_contacts where lower(email) = e;
    if found then
      update public.email_contacts set
        first_name = coalesce(first_name, nullif(btrim(r->>'first_name'), '')),
        last_name = coalesce(last_name, nullif(btrim(r->>'last_name'), '')),
        company = coalesce(company, nullif(btrim(r->>'company'), '')),
        phone = coalesce(phone, nullif(btrim(r->>'phone'), '')),
        tags = (select coalesce(array_agg(distinct t), '{}') from unnest(tags || add_tags) t where t <> ''),
        updated_at = now()
      where id = existing.id;
      updated := updated + 1;
    else
      insert into public.email_contacts (email, first_name, last_name, company, phone, tags, source)
      values (
        e,
        nullif(btrim(r->>'first_name'), ''),
        nullif(btrim(r->>'last_name'), ''),
        nullif(btrim(r->>'company'), ''),
        nullif(btrim(r->>'phone'), ''),
        (select coalesce(array_agg(distinct t), '{}') from unnest(add_tags) t where t <> ''),
        'import'
      );
      added := added + 1;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'skipped', skipped);
end;
$$;

-- Adds or removes a tag on several contacts.
create or replace function public.email_contacts_tag(ids uuid[], tag text, add boolean)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.email_contacts set
    tags = case
      when add then (select coalesce(array_agg(distinct t), '{}') from unnest(array_append(tags, tag)) t)
      else array_remove(tags, tag)
    end,
    updated_at = now()
  where id = any(ids);
$$;
