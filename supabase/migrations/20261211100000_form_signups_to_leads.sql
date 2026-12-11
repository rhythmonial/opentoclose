-- Anyone who fills out the audit, Alumni Program or consultant form (the
-- forms campaign emails link to) shows up under Leads on the Clients page,
-- unless they're already an open lead there.
create or replace function public.signup_source(tag text)
returns text language sql immutable as $$
  select case tag
    when 'site-audit' then 'Audit request'
    when 'site-signup' then 'Site sign-up'
    when 'site-founding' then 'Founding offer'
    when 'site-request_info' then 'Pricing info request'
    when 'site-manual' then 'Added by hand'
    when 'site-alumni' then 'Alumni early access'
    when 'site-consultant' then 'Consultant early access'
    when 'alumni-early-access' then 'Alumni early access'
    when 'consultant' then 'Consultant early access'
    else 'Site: ' || substr(tag, 6) end;
$$;

create or replace function public.form_to_lead(p_name text, p_email text, p_phone text, p_source text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_email is null or btrim(p_email) = '' then return; end if;
  if exists (
    select 1 from public.leads
    where lower(email) = lower(btrim(p_email)) and archived_at is null and status not in ('won', 'lost')
  ) then return; end if;
  insert into public.leads (name, email, phone, source, status, notes)
  values (coalesce(nullif(btrim(p_name), ''), btrim(p_email)), lower(btrim(p_email)), nullif(btrim(p_phone), ''), p_source, 'new', p_note);
end;
$$;
revoke all on function public.form_to_lead(text, text, text, text, text) from public, anon, authenticated;

create or replace function public.program_signup_to_lead()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.form_to_lead(
    new.name, new.email, new.phone, new.program,
    case new.program
      when 'alumni' then 'Alumni Program early access' || coalesce(' (' || new.plan || ')', '')
      else 'Consultant early access' || coalesce(' (' || new.setups_per_month || ' setups a month)', '')
    end || coalesce(E'\n' || new.notes, '')
  );
  return new;
end;
$$;
drop trigger if exists program_signups_to_leads on public.program_signups;
create trigger program_signups_to_leads after insert on public.program_signups
  for each row execute function public.program_signup_to_lead();

create or replace function public.audit_request_to_lead()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.form_to_lead(new.name, new.email, new.phone, 'audit',
    'OTC Audit request ($' || new.fee || ')' || coalesce(' for ' || nullif(btrim(new.team_name), ''), ''));
  return new;
end;
$$;
drop trigger if exists audit_requests_to_leads on public.audit_requests;
create trigger audit_requests_to_leads after insert on public.audit_requests
  for each row execute function public.audit_request_to_lead();

-- Audit requests since the first campaign went out.
select public.form_to_lead(name, email, phone, 'audit',
  'OTC Audit request ($' || fee || ')' || coalesce(' for ' || nullif(btrim(team_name), ''), ''))
from public.audit_requests where created_at > '2026-12-08';
