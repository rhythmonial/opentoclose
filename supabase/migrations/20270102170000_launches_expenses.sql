-- Repeating template launches can also run quarterly or yearly (same day).
alter table public.task_template_repeats drop constraint task_template_repeats_recurrence_check;
alter table public.task_template_repeats add constraint task_template_repeats_recurrence_check
  check (recurrence in ('weekly', 'monthly', 'quarterly', 'yearly'));

-- Each launch of a template, so its tasks can be updated to the latest
-- template later (same launch date, event and client).
create table public.task_template_launches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid not null references public.task_templates(id) on delete cascade,
  start_date date not null,
  event_id uuid references public.events(id) on delete set null,
  client_account_id uuid references public.client_accounts(id) on delete set null,
  repeat_id uuid references public.task_template_repeats(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.task_template_launches enable row level security;
create policy task_template_launches_staff on public.task_template_launches for all using (public.is_staff()) with check (public.is_staff());

-- Finance > Expenses: what's paid each month (fixed, or variable and
-- recorded each month), due on the same day every month.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  kind text not null default 'fixed' check (kind in ('fixed', 'variable')),
  amount_cents integer check (amount_cents >= 0),
  due_day integer not null check (due_day between 1 and 31),
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.expenses enable row level security;
create policy expenses_staff on public.expenses for all using (public.is_staff()) with check (public.is_staff());

-- What an expense came to in a month (month is its first day).
create table public.expense_entries (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount_cents integer not null check (amount_cents >= 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (expense_id, month)
);
alter table public.expense_entries enable row level security;
create policy expense_entries_staff on public.expense_entries for all using (public.is_staff()) with check (public.is_staff());

-- Tasks: archived (hidden), from which launch and template task, or for
-- which expense and month.
alter table public.staff_tasks
  add column archived_at timestamptz,
  add column launch_id uuid references public.task_template_launches(id) on delete set null,
  add column template_item_id uuid references public.task_template_items(id) on delete set null,
  add column expense_id uuid references public.expenses(id) on delete cascade,
  add column expense_month date;
create unique index staff_tasks_expense_month on public.staff_tasks (expense_id, expense_month) where expense_id is not null;
