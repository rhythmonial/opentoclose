-- One-time links we send people: "owner" asks an audit's client for their
-- account owner's details and login; "welcome" lets someone already on a
-- client account set their password and sign in. Only our team reads or
-- writes these directly; the link pages use the service role.
create table public.access_links (
  token uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('owner', 'welcome')),
  audit_id uuid references public.audit_requests(id) on delete cascade,
  client_account_id uuid references public.client_accounts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index access_links_user on public.access_links (user_id);
create index access_links_audit on public.access_links (audit_id);
alter table public.access_links enable row level security;
create policy access_links_staff on public.access_links for all using (public.is_staff()) with check (public.is_staff());
