-- Email campaigns: the people Josie emails (Leads tab), her campaigns, and
-- each email sent. Staff only; unsubscribes and delivery events come in
-- through server routes using the service role.

create table public.email_contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text,
  last_name text,
  company text,
  phone text,
  tags text[] not null default '{}',
  source text not null default 'manual',
  notes text,
  lead_id uuid references public.leads(id) on delete set null,
  unsubscribed_at timestamptz,
  bounced_at timestamptz,
  complained_at timestamptz,
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index email_contacts_email_key on public.email_contacts (lower(email));
create index email_contacts_tags_idx on public.email_contacts using gin (tags);

create table public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subject text not null default '',
  preview_text text not null default '',
  format text not null default 'markdown' check (format in ('markdown', 'html')),
  body text not null default '',
  -- Who it goes to: contacts with any of `tags` (all if empty), minus any
  -- with `exclude_tags`.
  tags text[] not null default '{}',
  exclude_tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'canceled')),
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.email_sends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.email_campaigns(id) on delete cascade,
  contact_id uuid references public.email_contacts(id) on delete set null,
  email text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'skipped')),
  message_id text,
  error text,
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (campaign_id, contact_id)
);
create index email_sends_campaign_status_idx on public.email_sends (campaign_id, status);
create index email_sends_message_id_idx on public.email_sends (message_id);

alter table public.email_contacts enable row level security;
alter table public.email_campaigns enable row level security;
alter table public.email_sends enable row level security;
create policy "staff manage email contacts" on public.email_contacts for all using (public.is_staff()) with check (public.is_staff());
create policy "staff manage email campaigns" on public.email_campaigns for all using (public.is_staff()) with check (public.is_staff());
create policy "staff manage email sends" on public.email_sends for all using (public.is_staff()) with check (public.is_staff());

-- Leads from the site (sign-ups, bookings, contact forms) join the email
-- list too, tagged by where they came from.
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
  insert into public.email_contacts (email, first_name, last_name, phone, source, lead_id, tags)
  values (
    lower(btrim(new.email)),
    nullif(split_part(btrim(new.name), ' ', 1), ''),
    nullif(btrim(substr(btrim(new.name), length(split_part(btrim(new.name), ' ', 1)) + 1)), ''),
    new.phone,
    'site',
    new.id,
    array['site-' || coalesce(nullif(new.source, ''), 'lead')]
  )
  on conflict (lower(email)) do update set lead_id = coalesce(public.email_contacts.lead_id, excluded.lead_id);
  return new;
end;
$$;
create trigger leads_to_email_contacts after insert on public.leads
  for each row execute function public.lead_to_email_contact();

-- The leads already on the site.
insert into public.email_contacts (email, first_name, last_name, phone, source, lead_id, tags, created_at)
select distinct on (lower(btrim(email)))
  lower(btrim(email)),
  nullif(split_part(btrim(name), ' ', 1), ''),
  nullif(btrim(substr(btrim(name), length(split_part(btrim(name), ' ', 1)) + 1)), ''),
  phone,
  'site',
  id,
  array['site-' || coalesce(nullif(source, ''), 'lead')],
  created_at
from public.leads
where email is not null and btrim(email) <> ''
order by lower(btrim(email)), created_at
on conflict (lower(email)) do nothing;
