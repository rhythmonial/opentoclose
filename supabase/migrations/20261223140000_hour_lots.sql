-- Each batch of setup hours an account gets, so each can expire 12 months
-- after it was bought (see /api/cron/hour-expiry). expired_hours is what was
-- left when it ran out (taken off client_accounts.hours_purchased then).
create table public.hour_lots (
  id uuid primary key default gen_random_uuid(),
  client_account_id uuid not null references public.client_accounts(id) on delete cascade,
  hours numeric(8,2) not null check (hours > 0),
  purchased_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 months',
  source text not null default 'purchase',
  expired_hours numeric(8,2) not null default 0,
  warned_at timestamptz,
  expired_at timestamptz,
  created_at timestamptz not null default now()
);
create index hour_lots_account on public.hour_lots (client_account_id, purchased_at);
alter table public.hour_lots enable row level security;
create policy hour_lots_staff on public.hour_lots for all using (public.is_staff()) with check (public.is_staff());
create policy hour_lots_members_read on public.hour_lots for select using (client_account_id = public.my_client_account_id());

-- Hours accounts already have: one batch from when the account started
-- (demo accounts are comped, not bought, so they don't expire).
insert into public.hour_lots (client_account_id, hours, purchased_at, expires_at, source)
select id, hours_purchased, created_at, created_at + interval '12 months', 'backfill'
from public.client_accounts
where hours_purchased > 0 and not comped;
