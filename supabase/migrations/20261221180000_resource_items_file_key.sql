-- A Resource Center item can play or open a private S3 file (Production
-- uploads): the page signs a short-lived link to this key.
alter table public.resource_items add column if not exists file_key text;
