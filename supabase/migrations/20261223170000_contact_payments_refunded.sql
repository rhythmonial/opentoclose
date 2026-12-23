-- How much of a payment was refunded (shown on the contact's history).
alter table public.contact_payments add column refunded_cents integer not null default 0;
