-- Social Media > Events: an event (a webinar) with a public registration
-- form. People give their name and email and pick every offered date and
-- time that works for them (a poll). Registering adds them to Contacts.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  open boolean not null default true,
  chosen_date_id uuid,
  created_at timestamptz not null default now()
);
create table public.event_dates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index event_dates_event on public.event_dates (event_id, starts_at);
alter table public.events add constraint events_chosen_date_fk
  foreign key (chosen_date_id) references public.event_dates(id) on delete set null;
create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  email text not null,
  date_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index event_registrations_email on public.event_registrations (event_id, lower(email));
alter table public.events enable row level security;
alter table public.event_dates enable row level security;
alter table public.event_registrations enable row level security;
-- The public form reads and writes through the server (service role).
create policy events_staff on public.events for all using (public.is_staff()) with check (public.is_staff());
create policy event_dates_staff on public.event_dates for all using (public.is_staff()) with check (public.is_staff());
create policy event_registrations_staff on public.event_registrations for all using (public.is_staff()) with check (public.is_staff());

-- A registration adds (or updates) the person in Contacts as a lead, with the
-- event's title as a source.
create or replace function public.event_registration_to_email_contact()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  src text := 'Event: ' || (select title from public.events where id = new.event_id);
begin
  insert into public.email_contacts (email, first_name, last_name, source, sources, tags, stage)
  values (lower(btrim(new.email)), nullif(btrim(new.first_name), ''), nullif(btrim(new.last_name), ''),
          'site', array[src], array['webinar'], 'lead')
  on conflict (lower(email)) do update
    set sources = case when src = any(public.email_contacts.sources) then public.email_contacts.sources
                       else array_append(public.email_contacts.sources, src) end,
        tags = case when 'webinar' = any(public.email_contacts.tags) then public.email_contacts.tags
                    else array_append(public.email_contacts.tags, 'webinar') end,
        first_name = coalesce(public.email_contacts.first_name, excluded.first_name),
        last_name = coalesce(public.email_contacts.last_name, excluded.last_name),
        stage = case when public.contact_stage_rank(public.email_contacts.stage) < 1 then 'lead'
                     else public.email_contacts.stage end,
        updated_at = now();
  return new;
end;
$$;
create trigger event_registrations_to_email_contacts
  after insert on public.event_registrations
  for each row execute function public.event_registration_to_email_contact();
