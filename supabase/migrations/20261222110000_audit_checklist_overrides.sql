-- Audit Setups (steps builder): edits to the audit checklist's names and the
-- client's wording (see applyAuditOverrides in src/lib/auditChecklist.ts).
create table public.audit_checklist_overrides (
  id text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.audit_checklist_overrides enable row level security;
create policy audit_checklist_overrides_staff on public.audit_checklist_overrides
  for all using (is_staff()) with check (is_staff());
