-- Files > Company: linked docs (a Google Doc or other link).
alter table public.company_files drop constraint if exists company_files_kind_check;
alter table public.company_files add constraint company_files_kind_check check (kind in ('folder', 'placeholder', 'file', 'link'));
alter table public.company_files add column if not exists url text;

-- Feedback marked reviewed (off the dashboard's Needs you).
alter table public.client_feedback add column if not exists reviewed_at timestamptz;

-- A payment checked off the dashboard's Recent payments.
alter table public.contact_payments add column if not exists dashboard_hidden_at timestamptz;

-- The expense categories, shorter (none were in use yet).
delete from public.expense_categories;
insert into public.expense_categories (name, sort_order) values
  ('Software', 1), ('Website', 2), ('Marketing', 3), ('Payment fees', 4), ('Education', 5),
  ('Legal', 6), ('Insurance', 7), ('Phone/Internet', 8), ('Supplies', 9), ('Taxes', 10),
  ('Business', 11), ('Travel/Events', 12), ('Other', 99);
