-- Finance > Services: the list of what's offered, with prices (a catalog to
-- keep; checkout prices are set in code and Stripe).
create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  description text not null default '',
  price_cents integer check (price_cents >= 0),
  billing text not null default 'one_time' check (billing in ('one_time', 'monthly', 'hourly', 'yearly')),
  hours numeric check (hours >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.services enable row level security;
create policy "staff manage services" on public.services for all using (public.is_staff()) with check (public.is_staff());

insert into public.services (name, description, price_cents, billing, hours, sort_order) values
  ('$55 OTC Audit', 'A review of their Open to Close account with a written report.', 5500, 'one_time', null, 0),
  ('OTC Setup (founding members)', 'The setup with a block of staff hours.', 55500, 'one_time', 10, 1),
  ('Monthly access', 'Access to the site after setup.', 11100, 'monthly', null, 2),
  ('Setup hours', 'Extra staff hours.', 12500, 'hourly', null, 3),
  ('Consulting', 'A one-on-one consulting session.', 15000, 'one_time', null, 4);
