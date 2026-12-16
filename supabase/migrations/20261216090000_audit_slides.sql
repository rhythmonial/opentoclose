-- An audit's presentation: one slide per screenshot, in the order of the
-- numbers in their file names, each with a title, the report items it
-- covers (checklist keys) and optional instructions. The cover and closing
-- slides come from a template, so they aren't stored.
create table public.audit_slides (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audit_requests(id) on delete cascade,
  position numeric not null,
  file_name text not null,
  image_path text not null,
  title text not null default '',
  items text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index audit_slides_audit_idx on public.audit_slides (audit_id, position);
alter table public.audit_slides enable row level security;
create policy audit_slides_staff on public.audit_slides for all using (is_staff()) with check (is_staff());

-- Screenshots: private, one folder per audit (<audit_id>/<file>). Staff
-- upload them; the client's slideshow gets short-lived links from the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audit-slides', 'audit-slides', false, 15728640, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

create policy "audit_slides_files_select_staff" on storage.objects for select
  using (bucket_id = 'audit-slides' and is_staff());
create policy "audit_slides_files_insert_staff" on storage.objects for insert
  with check (bucket_id = 'audit-slides' and is_staff());
create policy "audit_slides_files_delete_staff" on storage.objects for delete
  using (bucket_id = 'audit-slides' and is_staff());
