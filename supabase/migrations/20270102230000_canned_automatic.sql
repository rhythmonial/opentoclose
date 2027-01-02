-- Automatic emails send their canned wording: when each is sent, its fill-ins,
-- and bodies that match what the site fills in.
alter table public.canned_emails add column description text not null default '';
alter table public.canned_emails add column fields text[] not null default '{}';
update public.canned_emails set description = $cx$Sent to you when someone sends the OTC Audit request form, just before they go to pay.$cx$, subject = $cx$New OTC Audit request{{offer}}: {{team}}$cx$, body = $cx$New OTC Audit request

{{name}} ({{email}}, {{phone}})
{{team}}
{{owner}}
Owner's login: {{login_note}}

About their setup:
{{frustrations}}

[Open the request]({{link}})$cx$, fields = array['offer','name','email','phone','team','owner','login_note','frustrations','link'] where key = 'auto_new_audit';
update public.canned_emails set description = $cx$Sent to you when someone sends the Founding Group application.$cx$, subject = $cx$Founding group application: {{team}}$cx$, body = $cx$New founding group application

{{name}} ({{contact}})
{{team}} · {{structure}}
{{details}}

[See founding members]({{link}})$cx$, fields = array['name','contact','team','structure','details','link'] where key = 'auto_founding_app';
update public.canned_emails set description = $cx$Sent to you when a client asks a new question in Support.$cx$, subject = $cx$New support question: {{question}}$cx$, body = $cx${{name}} asked a question

{{message}}

[Open the support center]({{link}})$cx$, fields = array['name','question','message','link'] where key = 'auto_support_question';
update public.canned_emails set description = $cx$Sent to you when a client replies on one of their Support questions.$cx$, subject = $cx$New reply: {{question}}$cx$, body = $cx${{name}} replied

{{message}}

[Open the support center]({{link}})$cx$, fields = array['name','question','message','link'] where key = 'auto_support_client_reply';
update public.canned_emails set description = $cx$Sent to the client when you or your team reply to their Support question.$cx$, subject = $cx$Re: {{question}}$cx$, body = $cx$Josie's team replied to your question

{{reply}}

[View your question]({{link}})$cx$, fields = array['question','reply','link'] where key = 'auto_support_reply';
update public.canned_emails set description = $cx$Sent to you when a client clicks Request a set up on a step in their portal.$cx$, subject = $cx$Set up request: {{step}}$cx$, body = $cx${{name}} requested a set up

Please set up "{{step}}" for {{name}} using their setup hours.

[Open their client page]({{link}})$cx$, fields = array['name','step','link'] where key = 'auto_setup_request';
update public.canned_emails set description = $cx$Sent to the account owner when someone else on the team sends the owner's details (from the audit's owner details link), with their sign-up link.$cx$, subject = $cx$Your OTC setup is ready for you$cx$, body = $cx$Welcome, {{first_name}}!

Your team sent us your details for {{team}}'s OTC setup with Josie. Choose a password to sign in and see what's next. You can add the rest of your team once you're in.

[Set your password]({{link}})$cx$, fields = array['first_name','team','link'] where key = 'auto_owner_welcome';
update public.canned_emails set description = $cx$Sent to you when the account owner's details come in from the audit's owner details link.$cx$, subject = $cx$Account owner details in: {{team}}$cx$, body = $cx${{team}} sent their account owner's details

Owner: {{owner}}. Their OTC login is saved on the audit.

{{note}}

[{{button}}]({{link}})$cx$, fields = array['team','owner','note','button','link'] where key = 'auto_owner_details';
update public.canned_emails set description = $cx$Sent to a team member when the account owner invites them from their portal.$cx$, subject = $cx$You're invited to {{team}}'s OTC Setup$cx$, body = $cx${{owner_name}} invited you

Choose a password to sign in and follow your team's OTC setup with Josie.

[Set your password]({{link}})$cx$, fields = array['owner_name','team','link'] where key = 'auto_team_invite';
update public.canned_emails set description = $cx$Sent to a team member when the account owner hands them the Setup Initiation to fill in.$cx$, subject = $cx$Your Setup Initiation is ready for you$cx$, body = $cx${{owner_name}} asked you to fill in the Setup Initiation

It lists the changes from the audit we can make in OTC without changing how the team works day to day. Choose Go ahead or Let's discuss for each one, then send it.

{{password_note}}

[Open the form]({{link}})$cx$, fields = array['owner_name','password_note','link'] where key = 'auto_initiation_assigned';
update public.canned_emails set description = $cx$Sent to you when a client sends their Setup Initiation, and again if they change it.$cx$, subject = $cx${{status}}: {{team}}$cx$, body = $cx${{heading}}

{{name}} sent their Setup Initiation: {{go_ahead}} go ahead, {{discuss}} to discuss at the 1-on-1.

{{ready_note}}

[Open their setup]({{link}})$cx$, fields = array['status','heading','team','name','go_ahead','discuss','ready_note','link'] where key = 'auto_initiation_sent';
update public.canned_emails set description = $cx$Sent to you when a client sends an intake form from their portal, and when they update one.$cx$, subject = $cx${{status}}: {{team}}$cx$, body = $cx${{form}} {{sent}}

{{name}} at {{team}} {{action}} {{form}}.

[See their answers]({{link}})$cx$, fields = array['status','form','sent','name','team','action','link'] where key = 'auto_intake_in';
update public.canned_emails set description = $cx$Sent to you when a client leaves feedback on their portal's feedback page.$cx$, subject = $cx$New feedback from {{name}}$cx$, body = $cx$A client left feedback

{{name}} {{rated}}.

{{comment}}

[See feedback]({{link}})$cx$, fields = array['name','rated','comment','link'] where key = 'auto_feedback_in';
update public.canned_emails set description = $cx$Sent to you when someone signs up on the Alumni or Consultant program page.$cx$, subject = $cx${{program}}: {{name}}$cx$, body = $cx${{program}}

{{name}} ({{contact}})
{{details}}

[See everyone who signed up]({{link}})$cx$, fields = array['program','name','contact','details','link'] where key = 'auto_program_signup';
update public.canned_emails set description = $cx$Sent to you when someone pays one of your Stripe invoice links.$cx$, subject = $cx$Payment received: {{amount}} from {{name}}$cx$, body = $cx$Invoice link paid

{{payer}} paid {{amount}}.
For: {{description}}
{{details}}

[{{button}}]({{link}})$cx$, fields = array['name','payer','amount','description','details','button','link'] where key = 'auto_payment_received';
update public.canned_emails set description = $cx$Sent to you when someone pays for setup from the price boxes in their audit report or presentation.$cx$, subject = $cx$Setup paid: {{amount}} from {{name}}$cx$, body = $cx$Setup paid from an audit

{{payer}} paid {{amount}} for {{plan}} (audit fee credited).
Their audit, {{audit}}, is now marked Upsold and added to Existing OTC Setups.

[Open the audit]({{link}})$cx$, fields = array['name','payer','amount','plan','audit','link'] where key = 'auto_setup_paid';
update public.canned_emails set description = $cx$Sent to you by the daily check when clients' setup hours are a month from running out, or have run out.$cx$, subject = $cx${{status}} ({{count}})$cx$, body = $cx${{heading}}

{{list}}

[Open Clients]({{link}})$cx$, fields = array['status','count','heading','list','link'] where key = 'auto_hours_expiring';
update public.canned_emails set description = $cx$Sent to someone when they register for an event on its registration page.$cx$, subject = $cx$You're registered: {{event}}$cx$, body = $cx$Thanks for registering, {{first_name}}!

You're on the list for {{event}}.

{{times}}

We'll email you the final date and time and the link to join.

[Change my times]({{link}})$cx$, fields = array['first_name','event','times','link'] where key = 'auto_event_registered';
update public.canned_emails set description = $cx$Sent to everyone registered when you pick an event's final date, with add-to-calendar links.$cx$, subject = $cx${{event}}: {{when}}$cx$, body = $cx$It's set, {{first_name}}!

{{event}} will be on {{when}} ({{minutes}} minutes).

{{join_line}}

Add it to your calendar with the links below so you don't miss it.

[{{button}}]({{link}})$cx$, fields = array['first_name','event','when','minutes','join_line','button','link'] where key = 'auto_event_date';
update public.canned_emails set sent_to = null, description = $cx$Sent from the send icon on the Offboarding checklist, or from Drafting.$cx$ where key = 'auto_feedback_request';
update public.canned_emails set sent_to = null, description = $cx$Not sent automatically yet: send it from Drafting.$cx$, label = $cx$Launch list: pricing and setup$cx$ where key = 'auto_launch_info';
