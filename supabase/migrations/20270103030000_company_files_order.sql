-- Files > Company: drag to reorder, and documents always sit in a folder.
alter table public.company_files add column if not exists sort_order int not null default 0;
update public.company_files set parent_id = (select id from public.company_files where kind = 'folder' and parent_id is null order by created_at limit 1)
where kind <> 'folder' and parent_id is null and exists (select 1 from public.company_files where kind = 'folder');
