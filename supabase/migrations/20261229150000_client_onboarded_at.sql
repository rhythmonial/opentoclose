-- When staff marked a client's onboarding done (Clients > Onboarding).
alter table public.client_accounts add column onboarded_at timestamptz;
