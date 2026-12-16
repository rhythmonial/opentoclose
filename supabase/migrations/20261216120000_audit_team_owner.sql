-- The team owner for an audit: one of the contacts (email_contacts).
alter table public.audit_requests
  add column owner_contact_id uuid references public.email_contacts(id) on delete set null;
