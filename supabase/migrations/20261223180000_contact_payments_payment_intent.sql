-- The Stripe payment behind a contact payment, so its refunds can be found.
alter table public.contact_payments add column stripe_payment_intent text;
create index contact_payments_payment_intent on public.contact_payments (stripe_payment_intent);
