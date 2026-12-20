-- Document library: blank contract forms, reviewed once and reused on other
-- setups. State association forms are kept once per state; brokerage forms are
-- kept per brokerage (and can be reused by any setup in that brokerage).
alter table public.client_accounts add column if not exists brokerage text;

create table public.document_library (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('state','brokerage')),
  state text,
  brokerage text,
  category text,
  name text not null,
  form_code text,
  version text,
  storage_path text not null unique,
  file_name text not null,
  file_size integer,
  file_hash text,
  page_count integer,
  blanks jsonb not null default '[]'::jsonb,
  blank_count integer not null default 0,
  confirmed_pages integer[] not null default '{}',
  workflow_field_ids text[] not null default '{}',
  workflow_fields jsonb not null default '[]'::jsonb,
  source_document_id uuid references public.contract_documents(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (scope <> 'state' or state is not null),
  check (scope <> 'brokerage' or brokerage is not null)
);
create index document_library_state_idx on public.document_library (state);
create index document_library_brokerage_idx on public.document_library (lower(brokerage));
alter table public.document_library enable row level security;
create policy document_library_staff on public.document_library
  for all using (is_staff()) with check (is_staff());
