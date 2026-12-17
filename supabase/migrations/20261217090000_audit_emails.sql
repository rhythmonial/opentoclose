-- Emails drafted from an audit's page. A row with no sent_at is the saved
-- edit of a template (one per audit and template); a row with sent_at is the
-- history of what was sent.
create table public.audit_emails (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audit_requests(id) on delete cascade,
  template_key text not null,
  subject text not null,
  body text not null,
  to_email text,
  cc_email text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index audit_emails_draft_key on public.audit_emails (audit_id, template_key) where sent_at is null;
create index audit_emails_audit_idx on public.audit_emails (audit_id, created_at desc);
alter table public.audit_emails enable row level security;
create policy audit_emails_staff on public.audit_emails for all using (is_staff()) with check (is_staff());
