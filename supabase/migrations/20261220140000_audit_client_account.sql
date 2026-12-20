-- The client account an audit became (an Existing Setup).
alter table public.audit_requests add column if not exists client_account_id uuid references public.client_accounts(id) on delete set null;
create index if not exists audit_requests_client_account_idx on public.audit_requests (client_account_id);
