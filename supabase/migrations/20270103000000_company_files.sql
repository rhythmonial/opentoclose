-- Files > Company: Josie's own documents, in folders, with placeholders
-- for documents still to upload. Dev only.
create table public.company_files (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.company_files(id) on delete cascade,
  kind text not null check (kind in ('folder', 'placeholder', 'file')),
  name text not null,
  storage_path text,
  size_bytes bigint,
  mime_type text,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index company_files_parent_idx on public.company_files (parent_id);
alter table public.company_files enable row level security;
create policy company_files_dev on public.company_files for all using (public.is_dev()) with check (public.is_dev());

insert into storage.buckets (id, name, public) values ('company-files', 'company-files', false)
on conflict (id) do nothing;
create policy company_files_select_dev on storage.objects for select using (bucket_id = 'company-files' and public.is_dev());
create policy company_files_insert_dev on storage.objects for insert with check (bucket_id = 'company-files' and public.is_dev());
create policy company_files_update_dev on storage.objects for update using (bucket_id = 'company-files' and public.is_dev());
create policy company_files_delete_dev on storage.objects for delete using (bucket_id = 'company-files' and public.is_dev());
