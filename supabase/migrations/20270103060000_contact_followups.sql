-- Follow-ups with a lead or contact (a call, email, text...), kept on their
-- contact record by email.
create table public.contact_followups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  lead_id uuid references public.leads(id) on delete set null,
  channel text not null default 'note' check (channel in ('call', 'email', 'text', 'meeting', 'social', 'note')),
  body text not null default '',
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index contact_followups_email on public.contact_followups (lower(email));
alter table public.contact_followups enable row level security;
create policy contact_followups_staff on public.contact_followups for all using (public.is_staff()) with check (public.is_staff());
