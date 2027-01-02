-- Template tasks can be due a number of days after another template task is
-- done, and launching from the launch date can count back (days before).
alter table public.task_template_items drop constraint task_template_items_anchor_check;
alter table public.task_template_items drop constraint task_template_items_day_offset_check;
alter table public.task_template_items
  add column after_item_id uuid references public.task_template_items(id) on delete set null,
  add constraint task_template_items_anchor_check check (anchor in ('launch', 'poll_close', 'event_date', 'task')),
  add constraint task_template_items_day_offset_check check (day_offset between -3650 and 3650 and (anchor <> 'task' or day_offset >= 0));

-- A launched task waiting on another: it gets its due date, after_days after
-- the other is done.
alter table public.staff_tasks
  add column after_task_id uuid references public.staff_tasks(id) on delete set null,
  add column after_days integer check (after_days >= 0);

-- A template launch that repeats weekly (same weekday) or monthly (same day
-- of the month, or the month's last day when it's shorter).
create table public.task_template_repeats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid not null references public.task_templates(id) on delete cascade,
  recurrence text not null check (recurrence in ('weekly', 'monthly')),
  month_day integer check (month_day between 1 and 31),
  next_date date not null,
  event_id uuid references public.events(id) on delete set null,
  client_account_id uuid references public.client_accounts(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.task_template_repeats enable row level security;
create policy task_template_repeats_staff on public.task_template_repeats for all using (public.is_staff()) with check (public.is_staff());
