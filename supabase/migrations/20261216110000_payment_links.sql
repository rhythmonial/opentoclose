-- Stripe payment links ("invoice links") made from the site: by hand on the
-- Stripe tab, for an audit's upsell (its amount, audit fee credited), and
-- the two standard ones (hourly, 10-hour bundle). A link never expires;
-- one that's replaced is turned off.
create table public.payment_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('manual', 'upsell', 'hourly', 'bundle')),
  stripe_link_id text not null,
  url text not null,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  adjustable_quantity boolean not null default false,
  email text,
  audit_id uuid references public.audit_requests(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index payment_links_audit_idx on public.payment_links (audit_id, kind);
alter table public.payment_links enable row level security;
create policy payment_links_staff on public.payment_links for all using (is_staff()) with check (is_staff());
