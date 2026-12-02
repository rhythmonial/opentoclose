-- Campaigns can go to chosen stages (none chosen = any stage).
alter table public.email_campaigns add column stages text[] not null default '{}';
create index if not exists email_contacts_stage_idx on public.email_contacts (stage);
