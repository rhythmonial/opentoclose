-- Canned responses: sections by page or topic; who an automatic one goes to.
alter table public.canned_emails add column sent_to text check (sent_to in ('client', 'you'));
update public.canned_emails set sent_to = case category when 'Sent automatically to clients' then 'client' when 'Sent automatically to you' then 'you' end;
alter table public.canned_emails alter column category set default 'Other';
update public.canned_emails set category = 'Other' where category = 'My canned emails';
update public.canned_emails set category = case
  when key like 'audit_%' or key in ('auto_new_audit', 'auto_owner_details', 'auto_setup_paid') then 'Audits'
  when key in ('auto_founding_app', 'auto_launch_info') then 'New Setups'
  when key in ('auto_initiation_assigned', 'auto_initiation_sent', 'auto_setup_request') then 'Existing Setups'
  when key in ('auto_owner_welcome', 'auto_team_invite') then 'Onboarding'
  when key = 'auto_intake_in' then 'Intake Forms'
  when key in ('auto_event_registered', 'auto_event_date') then 'Events'
  when key in ('auto_support_question', 'auto_support_client_reply', 'auto_support_reply') then 'Support'
  when key in ('offboarding_hours', 'offboarding_thanks', 'auto_feedback_request', 'auto_feedback_in') then 'Offboarding'
  when key = 'auto_hours_expiring' then 'Clients'
  when key = 'auto_payment_received' then 'Payments'
  when key = 'auto_program_signup' then 'Programs'
  else category end
where key is not null;
