-- The Facebook group's total member count for a logged day; new members
-- are worked out from the change since the last logged count.
alter table public.social_group_log add column members integer check (members >= 0);
