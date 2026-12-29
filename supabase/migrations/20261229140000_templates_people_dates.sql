-- Task templates: a set of tasks, each due a number of days after the
-- template is launched (day 0 is the launch day).
create table public.task_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table public.task_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.task_templates(id) on delete cascade,
  title text not null,
  notes text not null default '',
  day_offset integer not null default 0 check (day_offset >= 0),
  sort_order integer not null default 0
);
create index task_template_items_template on public.task_template_items (template_id, day_offset, sort_order);
alter table public.task_templates enable row level security;
alter table public.task_template_items enable row level security;
create policy task_templates_staff on public.task_templates for all using (public.is_staff()) with check (public.is_staff());
create policy task_template_items_staff on public.task_template_items for all using (public.is_staff()) with check (public.is_staff());

-- The people (the client and their team) on a communication, deliverable,
-- feedback or offboarding: [{ id, name, email }].
alter table public.client_communications add column people jsonb not null default '[]'::jsonb;
alter table public.client_deliverables add column people jsonb not null default '[]'::jsonb;
alter table public.client_feedback add column people jsonb not null default '[]'::jsonb;
alter table public.client_offboarding add column people jsonb not null default '[]'::jsonb;

-- Payments: when a refund was made, and whether the paid date is only a
-- placeholder (payments from before the site with no date yet).
alter table public.contact_payments add column refunded_at timestamptz;
alter table public.contact_payments add column undated boolean not null default false;
