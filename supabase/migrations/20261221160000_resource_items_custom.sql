-- Custom: personal videos for one client. Only that client (and staff) can
-- read them.
alter table public.resource_items drop constraint if exists resource_items_category_check;
alter table public.resource_items add constraint resource_items_category_check
  check (category in ('training','replay','faq','custom'));
alter table public.resource_items add column if not exists client_account_id uuid
  references public.client_accounts(id) on delete cascade;
alter table public.resource_items add constraint resource_items_custom_client
  check (category <> 'custom' or client_account_id is not null);
drop policy if exists resource_items_read on public.resource_items;
create policy resource_items_read on public.resource_items
  for select to authenticated
  using (client_account_id is null or is_staff() or client_account_id = my_client_account_id());
