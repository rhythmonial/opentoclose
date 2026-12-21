-- Audit Setups: the whole audit checklist (pillars, sections, items and the
-- client's wording), once it's been edited there. Until then the one in
-- the code is used (with any audit_checklist_overrides).
create table public.audit_checklist (
  id text primary key default 'current',
  steps jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.audit_checklist enable row level security;
create policy audit_checklist_staff on public.audit_checklist
  for all using (is_staff()) with check (is_staff());
