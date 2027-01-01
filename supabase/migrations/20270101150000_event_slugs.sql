-- Events get a readable link (/events/otc-goal-setting) instead of the id.
alter table public.events add column slug text;
update public.events set slug = 'otc-goal-setting' where id = '72d95f3f-c2bc-4dcf-879b-bfe874a61181';
update public.events set slug = trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')) || '-' || left(id::text, 4) where slug is null;
alter table public.events alter column slug set not null;
alter table public.events add constraint events_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80);
create unique index events_slug on public.events (slug);
