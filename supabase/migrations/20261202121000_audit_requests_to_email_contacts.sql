-- People who request an audit join the email list too (tagged site-audit).
create or replace function public.audit_request_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;
  insert into public.email_contacts (email, first_name, last_name, phone, company, source, tags)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    nullif(btrim(new.team_name), ''),
    'site',
    array['site-audit']
  )
  on conflict (lower(email)) do update
    set tags = case when 'site-audit' = any(public.email_contacts.tags) then public.email_contacts.tags
                    else array_append(public.email_contacts.tags, 'site-audit') end,
        updated_at = now();
  return new;
end;
$$;
create trigger audit_requests_to_email_contacts after insert on public.audit_requests
  for each row execute function public.audit_request_to_email_contact();

insert into public.email_contacts (email, first_name, last_name, phone, company, source, tags, created_at)
select distinct on (lower(btrim(email)))
  lower(btrim(email)),
  nullif(split_part(btrim(name), ' ', 1), ''),
  nullif(btrim(substr(btrim(name), length(split_part(btrim(name), ' ', 1)) + 1)), ''),
  phone,
  nullif(btrim(team_name), ''),
  'site',
  array['site-audit'],
  created_at
from public.audit_requests
where email is not null and btrim(email) <> ''
order by lower(btrim(email)), created_at
on conflict (lower(email)) do update
  set tags = case when 'site-audit' = any(public.email_contacts.tags) then public.email_contacts.tags
                  else array_append(public.email_contacts.tags, 'site-audit') end;
