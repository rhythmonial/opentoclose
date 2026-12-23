-- A client made from a payment we couldn't match to anyone (a payment link
-- paid by someone new): waits in Clients > Unassigned until Josie picks New
-- or Existing setup for it.
alter table public.client_accounts add column unassigned boolean not null default false;
