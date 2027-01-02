-- A task can link to a page of the site (a path like /dashboard/campaigns).
alter table public.staff_tasks add column link text check (link is null or (link ~ '^/' and length(link) <= 300));
