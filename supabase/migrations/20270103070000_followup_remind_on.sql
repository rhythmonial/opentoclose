-- A follow-up's reminder: the lead comes back to the dashboard's Needs you that day.
alter table public.contact_followups add column if not exists remind_on date;
