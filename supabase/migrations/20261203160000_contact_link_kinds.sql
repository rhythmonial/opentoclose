-- Connections by hand are either the same person (another email) or a
-- teammate.
alter table public.email_contact_links add column kind text not null default 'person' check (kind in ('person', 'team'));
