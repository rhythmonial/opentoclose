-- Items taken off a slide stay with it, hidden (shaded in the builder, not
-- on the slide), so they don't go back to the list of items to assign.
alter table public.audit_slides add column hidden_items text[] not null default '{}';
