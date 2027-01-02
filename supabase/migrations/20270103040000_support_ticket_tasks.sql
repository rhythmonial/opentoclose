-- A client's support question is a task (due the day it comes in); one per ticket.
alter table public.staff_tasks add column if not exists support_ticket_id uuid references public.support_tickets(id) on delete cascade;
create unique index if not exists staff_tasks_support_ticket_key on public.staff_tasks (support_ticket_id) where support_ticket_id is not null;
