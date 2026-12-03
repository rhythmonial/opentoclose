-- Each audit request keeps what it costs ($55, or $29 from the past-client
-- link), so checkout, revenue and the implementation credit use it.
alter table public.audit_requests add column fee integer not null default 55;

-- Early-access sign-ups: past members for the Alumni Program, and OTC
-- consultants for the setup tool's waiting list.
create table public.program_signups (
  id uuid primary key default gen_random_uuid(),
  program text not null check (program in ('alumni', 'consultant')),
  name text not null,
  email text not null,
  phone text,
  company text,
  plan text check (plan in ('monthly', 'yearly')),
  setups_per_month text,
  notes text,
  created_at timestamptz not null default now()
);
alter table public.program_signups enable row level security;
create policy program_signups_insert_anyone on public.program_signups for insert
  with check (
    length(btrim(name)) between 1 and 120
    and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and length(email) <= 200
  );
create policy program_signups_select_staff on public.program_signups for select using (is_staff());
create policy program_signups_delete_staff on public.program_signups for delete using (is_staff());

-- Each sign-up lands in Contacts with its program's tag. They're at least
-- a lead; past clients and clients stay where they are.
create or replace function public.program_signup_to_email_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tag text := case new.program when 'alumni' then 'alumni-early-access' else 'consultant-waitlist' end;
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
create trigger program_signups_to_email_contacts after insert on public.program_signups
  for each row execute function public.program_signup_to_email_contact();

-- Visitors can only book at one of the two prices.
alter table public.audit_requests add constraint audit_requests_fee_check check (fee in (55, 29));
