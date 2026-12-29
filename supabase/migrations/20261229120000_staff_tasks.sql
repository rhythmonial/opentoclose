-- My Tasks: each staff member's to-dos. A recurring task makes its next
-- one when it's completed.
create table public.staff_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  notes text not null default '',
  due_date date,
  recurrence text not null default 'none' check (recurrence in ('none','daily','weekly','monthly','yearly')),
  client_account_id uuid references public.client_accounts(id) on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index staff_tasks_owner on public.staff_tasks (owner_id, done_at, due_date);
alter table public.staff_tasks enable row level security;
create policy staff_tasks_staff on public.staff_tasks for all using (public.is_staff()) with check (public.is_staff());
