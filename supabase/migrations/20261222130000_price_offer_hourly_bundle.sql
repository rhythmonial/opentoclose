-- Existing setups: what they're offered once the setup is done (pay as you
-- go hours or the 10-hour bundle).
alter table public.client_accounts drop constraint client_accounts_price_offer_check;
alter table public.client_accounts add constraint client_accounts_price_offer_check
  check (price_offer = any (array['founding', 'first_month', 'hourly', 'bundle']));
