-- Every payment taken through Stripe (site checkouts, the audit fee, audit
-- upsells, payment links, monthly renewals), tied to the payer's contact so
-- each contact has a payment history. Written by the Stripe webhook.
create table public.contact_payments (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.email_contacts(id) on delete set null,
  email text not null,
  amount_cents integer not null,
  description text not null default '',
  kind text not null default '',
  stripe_session_id text unique,
  stripe_invoice_id text unique,
  client_account_id uuid references public.client_accounts(id) on delete set null,
  audit_id uuid references public.audit_requests(id) on delete set null,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index contact_payments_contact on public.contact_payments (contact_id, paid_at desc);
create index contact_payments_email on public.contact_payments (lower(email));
alter table public.contact_payments enable row level security;
create policy contact_payments_staff on public.contact_payments for all using (public.is_staff()) with check (public.is_staff());
