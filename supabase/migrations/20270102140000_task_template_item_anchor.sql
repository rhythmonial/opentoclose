-- A template task is due a number of days after the launch date, or a
-- number of days before or after an event's voting close or event date.
alter table public.task_template_items
  add column anchor text not null default 'launch' check (anchor in ('launch', 'poll_close', 'event_date'));
alter table public.task_template_items drop constraint task_template_items_day_offset_check;
alter table public.task_template_items add constraint task_template_items_day_offset_check
  check (day_offset between -3650 and 3650 and (anchor <> 'launch' or day_offset >= 0));
