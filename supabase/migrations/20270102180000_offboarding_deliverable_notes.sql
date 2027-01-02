-- Offboarding starts with a deliverable; notes are a list.
alter table public.client_offboarding
  add column deliverable_id uuid references public.client_deliverables(id) on delete set null;
update public.client_offboarding o set deliverable_id = (
  select d.id from public.client_deliverables d where d.client_account_id = o.client_account_id order by d.created_at limit 1
);
create table public.client_offboarding_notes (
  id uuid primary key default gen_random_uuid(),
  client_account_id uuid not null references public.client_offboarding(client_account_id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.client_offboarding_notes enable row level security;
create policy client_offboarding_notes_staff on public.client_offboarding_notes for all using (public.is_staff()) with check (public.is_staff());
insert into public.client_offboarding_notes (client_account_id, body)
  select client_account_id, notes from public.client_offboarding where notes <> '';
