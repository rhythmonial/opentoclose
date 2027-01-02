-- Expenses: categories (to group them and chart them) and yearly expenses.
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.expense_categories enable row level security;
create policy expense_categories_staff on public.expense_categories for all using (public.is_staff()) with check (public.is_staff());

insert into public.expense_categories (name, sort_order) values
  ('Software & subscriptions', 1),
  ('Website & hosting', 2),
  ('Marketing & advertising', 3),
  ('Contractors & assistants', 4),
  ('Payment processing fees', 5),
  ('Education & certifications', 6),
  ('Legal & accounting', 7),
  ('Insurance', 8),
  ('Phone & internet', 9),
  ('Office & equipment', 10),
  ('Taxes, licenses & fees', 11),
  ('Travel & events', 12),
  ('Other', 99);

alter table public.expenses
  add column category_id uuid references public.expense_categories(id) on delete set null,
  add column frequency text not null default 'monthly' check (frequency in ('monthly', 'annual')),
  add column due_month int check (due_month between 1 and 12);
