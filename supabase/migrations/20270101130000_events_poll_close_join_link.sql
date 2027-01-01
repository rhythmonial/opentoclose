-- Events: when voting on dates closes (shown on the form), the link to join
-- (sent with the chosen date and in the calendar invite), and how long it runs.
alter table public.events add column poll_closes_at timestamptz;
alter table public.events add column join_url text not null default '';
alter table public.events add column duration_minutes integer not null default 60 check (duration_minutes between 5 and 600);
