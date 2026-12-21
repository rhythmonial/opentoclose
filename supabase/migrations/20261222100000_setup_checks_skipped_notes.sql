-- Report Checklist: to-dos struck off the plan (skipped) and Josie's note
-- on each (item key -> text).
alter table public.client_setup_checks
  add column skipped text[] not null default '{}',
  add column notes jsonb not null default '{}'::jsonb;
