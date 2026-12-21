-- Production (Resources > Production): the social videos library becomes a
-- library of videos, documents and links. Uploaded files go in a public
-- bucket (random paths); one can be published to the Resource Center, which
-- links it to a resource_items row.
alter table public.social_videos add column if not exists kind text not null default 'video'
  check (kind in ('video','document','link'));
alter table public.social_videos add column if not exists file_path text;
alter table public.social_videos add column if not exists resource_item_id uuid
  references public.resource_items(id) on delete set null;

insert into storage.buckets (id, name, public, file_size_limit)
values ('resource-files', 'resource-files', true, 52428800)
on conflict (id) do nothing;

create policy resource_files_staff_insert on storage.objects for insert
  with check (bucket_id = 'resource-files' and is_staff());
create policy resource_files_staff_update on storage.objects for update
  using (bucket_id = 'resource-files' and is_staff());
create policy resource_files_staff_delete on storage.objects for delete
  using (bucket_id = 'resource-files' and is_staff());
