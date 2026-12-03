-- Consultants register for early access; they're tagged "consultant".
create or replace function public.program_signup_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tag text := case new.program when 'alumni' then 'alumni-early-access' else 'consultant' end;
begin
  insert into public.email_contacts (email, first_name, last_name, phone, company, source, tags, stage)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    nullif(btrim(new.phone), ''),
    nullif(btrim(new.company), ''),
    'site',
    array[tag],
    'lead'
  )
  on conflict (lower(email)) do update
    set tags = case when tag = any(public.email_contacts.tags) then public.email_contacts.tags
                    else array_append(public.email_contacts.tags, tag) end,
        company = coalesce(public.email_contacts.company, excluded.company),
        phone = coalesce(public.email_contacts.phone, excluded.phone),
        stage = case when public.contact_stage_rank(public.email_contacts.stage) < 1 then 'lead'
                     else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;
update public.email_contacts set tags = array_replace(tags, 'consultant-early-access', 'consultant') where 'consultant-early-access' = any(tags);
