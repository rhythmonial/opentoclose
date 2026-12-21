-- Accounts the site posts to for us (YouTube). The refresh token is
-- encrypted, and with no policies only the server (service key) can read it.
create table if not exists public.integrations (
  provider text primary key,
  account_name text,
  refresh_token text not null,
  connected_at timestamptz not null default now()
);
alter table public.integrations enable row level security;
