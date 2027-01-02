-- Our note on a piece of client feedback.
alter table public.client_feedback add column note text not null default '';
