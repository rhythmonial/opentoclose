-- The Clients tab: a log of conversations with each client, what we owe
-- them (deliverables), their feedback, offboarding checklists, and intake
-- forms (built by staff, filled in by clients).

create table public.client_communications (
  id uuid primary key default gen_random_uuid(),
  client_account_id uuid not null references public.client_accounts(id) on delete cascade,
  channel text not null default 'email' check (channel in ('email','call','meeting','text','note')),
  direction text not null default 'out' check (direction in ('in','out')),
  subject text not null default '',
  body text not null default '',
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index client_communications_account on public.client_communications (client_account_id, occurred_at desc);
alter table public.client_communications enable row level security;
create policy client_communications_staff on public.client_communications for all using (public.is_staff()) with check (public.is_staff());

create table public.client_deliverables (
  id uuid primary key default gen_random_uuid(),
  client_account_id uuid not null references public.client_accounts(id) on delete cascade,
  title text not null,
  notes text not null default '',
  due_date date,
  status text not null default 'not_started' check (status in ('not_started','in_progress','delivered','approved')),
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index client_deliverables_account on public.client_deliverables (client_account_id, due_date);
alter table public.client_deliverables enable row level security;
create policy client_deliverables_staff on public.client_deliverables for all using (public.is_staff()) with check (public.is_staff());

create table public.client_feedback (
  id uuid primary key default gen_random_uuid(),
  client_account_id uuid references public.client_accounts(id) on delete cascade,
  submitted_by uuid references public.profiles(id) on delete set null,
  name text not null default '',
  rating integer check (rating between 1 and 5),
  comment text not null default '',
  source text not null default 'portal' check (source in ('portal','staff')),
  created_at timestamptz not null default now()
);
create index client_feedback_account on public.client_feedback (client_account_id, created_at desc);
alter table public.client_feedback enable row level security;
create policy client_feedback_staff on public.client_feedback for all using (public.is_staff()) with check (public.is_staff());
create policy client_feedback_member_insert on public.client_feedback for insert
  with check (client_account_id = public.my_client_account_id() and submitted_by = auth.uid());
create policy client_feedback_member_read on public.client_feedback for select
  using (client_account_id = public.my_client_account_id());

create table public.client_offboarding (
  client_account_id uuid primary key references public.client_accounts(id) on delete cascade,
  steps jsonb not null default '{}'::jsonb,
  notes text not null default '',
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.client_offboarding enable row level security;
create policy client_offboarding_staff on public.client_offboarding for all using (public.is_staff()) with check (public.is_staff());

create table public.intake_forms (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  fields jsonb not null default '[]'::jsonb,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.intake_forms enable row level security;
create policy intake_forms_staff on public.intake_forms for all using (public.is_staff()) with check (public.is_staff());
create policy intake_forms_member_read on public.intake_forms for select using (active and public.my_client_account_id() is not null);

create table public.intake_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.intake_forms(id) on delete cascade,
  client_account_id uuid not null references public.client_accounts(id) on delete cascade,
  submitted_by uuid references public.profiles(id) on delete set null,
  answers jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  unique (form_id, client_account_id)
);
alter table public.intake_responses enable row level security;
create policy intake_responses_staff on public.intake_responses for all using (public.is_staff()) with check (public.is_staff());
create policy intake_responses_member on public.intake_responses for all
  using (client_account_id = public.my_client_account_id())
  with check (client_account_id = public.my_client_account_id());
