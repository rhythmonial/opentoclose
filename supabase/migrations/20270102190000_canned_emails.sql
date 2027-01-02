-- HQ > Emails: canned emails to draft from. Audit ones are the ones the
-- audit page uses; automatic ones are copies of what the site sends.
create table public.canned_emails (
  id uuid primary key default gen_random_uuid(),
  key text unique,
  category text not null default 'My canned emails',
  label text not null check (length(label) between 1 and 200),
  subject text not null default '',
  body text not null default '',
  automatic boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.canned_emails enable row level security;
create policy canned_emails_staff on public.canned_emails for all using (public.is_staff()) with check (public.is_staff());

insert into public.canned_emails (key, category, label, subject, body, automatic, sort_order) values
  ($cx$audit_payment_link$cx$, $cx$Audit$cx$, $cx$Payment Link$cx$, $cx$OTC Audit Payment Link$cx$, $cx$Hi again!

As promised, here's the [payment link]({{payment_link}}) to get started!

I'm looking forward to getting you going!$cx$, false, 0),
  ($cx$audit_audit_booked$cx$, $cx$Audit$cx$, $cx$Audit Booked$cx$, $cx$Your OTC Audit is booked for {{audit_date}}$cx$, $cx$Hi {{greeting}}!

You're all set! Your OTC Audit is booked for {{audit_date}}, and you'll get your written report and slideshow walkthrough by {{report_due}}.
{{#no_login}}
If you chose to share your login directly, please text it to 813-906-6019 before your Audit Date:
"OTC Audit for {{name}} at {{team}} - username, password"
{{/no_login}}
I'm excited to dive in and help you get your account running smoothly!

Talk soon 🤗
Josie$cx$, false, 1),
  ($cx$audit_send_report$cx$, $cx$Audit$cx$, $cx$Send Report$cx$, $cx$Your OTC Audit Report is ready$cx$, $cx$Hi {{greeting}}!

Your OTC Audit is complete! Here's your [OTC Audit Report]({{report_link}}) and [Presentation]({{video_link}}) showing where to find each correction in your account.

These will break down what to fix, work on, and improve across your whole account, from your settings and fields to your templates, intake forms, and views. Go through the presentation and use the report as a checklist.
{{#upsell}}
**Want me to make these updates for you?**

Based on what I found, I estimate about {{upsell_hours}} hours of work between 1-on-1 and implementation time.
{{#bundle}}
That's {{upsell_pricing}}, and your {{audit_fee}} audit fee is credited, so your total would be {{upsell_amount}}. Bundle hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services. You can [pay here]({{upsell_link}})!

Prefer to pay as you go? You can pay ${{hourly_rate}}/hour [here]({{hourly_link}}) instead. Just select the number of hours you'd like to start with, and we can go from there!
{{/bundle}}{{#hourly}}
At ${{hourly_rate}}/hour, with your {{audit_fee}} audit fee credited, your total would be {{upsell_amount}}. You can [pay here]({{upsell_link}})!

OTC setups are never really done. If you'd like to save {{bundle_savings}}, [purchase the 10-hour bundle for ${{bundle_price}}]({{bundle_link}}) instead. These hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services.
{{/hourly}}{{/upsell}}
Have questions? Just reply to this email.

Josie$cx$, false, 2),
  ($cx$audit_updated_links$cx$, $cx$Audit$cx$, $cx$Updated Payment Links$cx$, $cx$Updated payment links with your audit credit$cx$, $cx$Hi {{greeting}}!

I wanted to send you updated payment links for the updates we discussed. These include the {{audit_fee}} credit for your OTC Audit, which is applied automatically at checkout.

**Pay as you go:** you can pay ${{hourly_rate}}/hour [here]({{hourly_link}}). Just select the number of hours you'd like to start with, and we can go from there!

**10-hour bundle:** you can purchase the 10-hour bundle for ${{bundle_price}} [here]({{bundle_link}}). Bundle hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services.

If you've already paid, just let me know and I'll make sure your credit is applied.

Have questions? Just reply to this email.

Josie$cx$, false, 3),
  ($cx$audit_setup_offer$cx$, $cx$Audit$cx$, $cx$Setup Offer$cx$, $cx$Let's get your OTC updates done$cx$, $cx$Hi {{greeting}}!

Now that you've had a chance to look through your audit, I'd love to take the updates off your plate.

Based on what I found, I estimate about {{upsell_hours}} hours of work. That's {{upsell_pricing}}, and your {{audit_fee}} audit fee is credited toward it, so your total would be {{upsell_amount}}.

Just reply "Let's do it" and I'll get you scheduled.

Josie$cx$, false, 4),
  ($cx$audit_setup_follow_up$cx$, $cx$Audit$cx$, $cx$Setup Follow-up$cx$, $cx$Following up on your OTC updates$cx$, $cx$Hi {{greeting}}!

I wanted to follow up on your OTC Audit and see if you had any questions about the report or the updates.

Your $55 credit toward implementation is available through 12/31, and I'd be happy to walk you through what I'd tackle first.

Just reply here and we'll find a time.

Josie$cx$, false, 5),
  ($cx$offboarding_hours$cx$, $cx$Offboarding$cx$, $cx$Final hours summary$cx$, $cx$Your OTC setup hours summary$cx$, $cx$Hi {{first_name}}!

As we wrap up your OTC setup, here's a summary of your setup hours: {{hours_used}} used of {{hours_purchased}}.

It's been a pleasure working with {{team}}. Have questions about anything we set up? Just reply to this email.

Josie$cx$, false, 0),
  ($cx$offboarding_thanks$cx$, $cx$Offboarding$cx$, $cx$Thank you$cx$, $cx$Thank you, {{first_name}}!$cx$, $cx$Hi {{first_name}}!

Thank you for trusting me with {{team}}'s Open to Close setup. It was a joy working with you!

If you ever need a hand with OTC again, I'm just an email away.

Josie$cx$, false, 1),
  ($cx$auto_event_registered$cx$, $cx$Sent automatically to clients$cx$, $cx$You're registered (event)$cx$, $cx$You're registered: {{event}}$cx$, $cx$Thanks for registering, {{first_name}}!

You're on the list for {{event}}.

Times that work for you:
{{times}}

We'll email you the final date and time and the link to join.

[Change my times]({{link}})$cx$, true, 0),
  ($cx$auto_event_date$cx$, $cx$Sent automatically to clients$cx$, $cx$Event date chosen$cx$, $cx${{event}}: {{when}}$cx$, $cx$It's set, {{first_name}}!

{{event}} will be on {{when}} ({{minutes}} minutes).

Join here: {{join_link}}

Add it to your calendar with the links below so you don't miss it.

[Join link]({{join_link}})$cx$, true, 1),
  ($cx$auto_feedback_request$cx$, $cx$Sent automatically to clients$cx$, $cx$Feedback request$cx$, $cx$How did your OTC setup go?$cx$, $cx$We'd love your feedback

Hi {{first_name}},

Thank you for working with us on your Open to Close setup. Would you take a minute to tell us how it went? Your feedback helps us make every setup better.

[Leave feedback]({{feedback_link}})$cx$, true, 2),
  ($cx$auto_team_invite$cx$, $cx$Sent automatically to clients$cx$, $cx$Team member invite$cx$, $cx$You're invited to {{team}}'s OTC Setup$cx$, $cx${{owner_name}} invited you

Choose a password to sign in and follow your team's OTC setup with Josie.

[Set your password]({{link}})$cx$, true, 3),
  ($cx$auto_owner_welcome$cx$, $cx$Sent automatically to clients$cx$, $cx$Account owner welcome$cx$, $cx$Your OTC setup is ready for you$cx$, $cx$Welcome, {{first_name}}!

Your team sent us your details for {{team}}'s OTC setup with Josie. Choose a password to sign in and see what's next. You can add the rest of your team once you're in.

[Set your password]({{link}})$cx$, true, 4),
  ($cx$auto_initiation_assigned$cx$, $cx$Sent automatically to clients$cx$, $cx$Setup Initiation assigned$cx$, $cx$Your Setup Initiation is ready for you$cx$, $cx${{owner_name}} asked you to fill in the Setup Initiation

It lists the changes from the audit we can make in OTC without changing how the team works day to day. Choose Go ahead or Let's discuss for each one, then send it.

[Open the form]({{link}})$cx$, true, 5),
  ($cx$auto_support_reply$cx$, $cx$Sent automatically to clients$cx$, $cx$Support reply$cx$, $cx$Re: {{question}}$cx$, $cx$Josie's team replied to your question

{{reply}}

[View your question]({{link}})$cx$, true, 6),
  ($cx$auto_launch_info$cx$, $cx$Sent automatically to clients$cx$, $cx$Launch list: pricing and setup (not sent yet)$cx$, $cx$OTC Setup — pricing & what setup looks like$cx$, $cx$Hi {{first_name}},

Thanks for your interest in Open to Close setup.

One important note: anyone on the team can request info, but the account itself has to be created and paid for by the broker/team owner — that's who we set up and bill directly. Once the owner signs up, they can invite admins (like you, if you're not the owner) from their Profile page to help run day-to-day setup.

Here's what setup looks like:
1. The owner signs up and adds the Setup.
2. We send a short set of prep sheets covering your workflow fields, contacts & roles, document templates, and date rules.
3. The owner (or an admin they've invited) fills those out at their own pace, with sample templates to start from.
4. We review what's submitted and build it into your OTC account.
5. Kickoff call, then you're live.

Pricing:
- Founding member setup — $555 + $111/month (renews until you cancel), up to 10 hours of setup support from our team

Reply to this email any time with questions — happy to walk you through it.$cx$, true, 7),
  ($cx$auto_new_audit$cx$, $cx$Sent automatically to you$cx$, $cx$New audit request$cx$, $cx$New OTC Audit request: {{team}}$cx$, $cx$New OTC Audit request

{{name}} ({{email}}, {{phone}})
{{team}}
Account owner: {{owner}}
Owner's login: {{login_note}}

About their setup:
{{frustrations}}

[Open the request]({{link}})$cx$, true, 0),
  ($cx$auto_founding_app$cx$, $cx$Sent automatically to you$cx$, $cx$Founding group application$cx$, $cx$Founding group application: {{team}}$cx$, $cx$New founding group application

{{name}} ({{email}}, {{phone}})
{{team}} · {{structure}}
{{answers}}

[See founding members]({{link}})$cx$, true, 1),
  ($cx$auto_support_question$cx$, $cx$Sent automatically to you$cx$, $cx$Support question$cx$, $cx$New support question: {{question}}$cx$, $cx${{name}} asked a question

{{message}}

[Open the support center]({{link}})$cx$, true, 2),
  ($cx$auto_support_client_reply$cx$, $cx$Sent automatically to you$cx$, $cx$Support reply from a client$cx$, $cx$New reply: {{question}}$cx$, $cx${{name}} replied

{{message}}

[Open the support center]({{link}})$cx$, true, 3),
  ($cx$auto_setup_request$cx$, $cx$Sent automatically to you$cx$, $cx$Set up request$cx$, $cx$Set up request: {{step}}$cx$, $cx${{name}} requested a set up

Please set up "{{step}}" for {{name}} using their setup hours.

[Open their client page]({{link}})$cx$, true, 4),
  ($cx$auto_owner_details$cx$, $cx$Sent automatically to you$cx$, $cx$Account owner details in$cx$, $cx$Account owner details in: {{team}}$cx$, $cx${{team}} sent their account owner's details

Owner: {{owner}}. Their OTC login is saved on the audit.

[Open their client page]({{link}})$cx$, true, 5),
  ($cx$auto_feedback_in$cx$, $cx$Sent automatically to you$cx$, $cx$Client feedback in$cx$, $cx$New feedback from {{name}}$cx$, $cx$A client left feedback

{{name}} rated their setup {{rating}} out of 5.

"{{comment}}"

[See feedback]({{link}})$cx$, true, 6),
  ($cx$auto_initiation_sent$cx$, $cx$Sent automatically to you$cx$, $cx$Setup Initiation sent or changed$cx$, $cx$Ready to start: {{team}}$cx$, $cx$You can get started on {{team}}

{{name}} sent their Setup Initiation: {{go_ahead}} go ahead, {{discuss}} to discuss at the 1-on-1.

The go-ahead items are ready for you to start on.

[Open their setup]({{link}})$cx$, true, 7),
  ($cx$auto_intake_in$cx$, $cx$Sent automatically to you$cx$, $cx$Intake form in or updated$cx$, $cx$Intake form in: {{team}}$cx$, $cx${{form}} sent

{{name}} at {{team}} filled in {{form}}.

[See their answers]({{link}})$cx$, true, 8),
  ($cx$auto_program_signup$cx$, $cx$Sent automatically to you$cx$, $cx$Program sign-up$cx$, $cx${{program}}: {{name}}$cx$, $cx${{program}}

{{name}} ({{email}}, {{phone}})
{{company}}
Plan: {{plan}}

[See everyone who signed up]({{link}})$cx$, true, 9),
  ($cx$auto_payment_received$cx$, $cx$Sent automatically to you$cx$, $cx$Invoice link paid$cx$, $cx$Payment received: {{amount}} from {{name}}$cx$, $cx$Invoice link paid

{{name}} ({{email}}) paid {{amount}}.
For: {{description}}
{{hours}} hours were added to their account (good for 12 months).

[Open the client]({{link}})$cx$, true, 10),
  ($cx$auto_setup_paid$cx$, $cx$Sent automatically to you$cx$, $cx$Setup paid from an audit$cx$, $cx$Setup paid: {{amount}} from {{name}}$cx$, $cx$Setup paid from an audit

{{name}} ({{email}}) paid {{amount}} for {{plan}} (audit fee credited).
Their audit, {{audit}}, is now marked Upsold and added to Existing OTC Setups.

[Open the audit]({{link}})$cx$, true, 11),
  ($cx$auto_hours_expiring$cx$, $cx$Sent automatically to you$cx$, $cx$Setup hours expiring or expired$cx$, $cx$Setup hours expiring soon ({{count}})$cx$, $cx$Setup hours expire in a month

These clients have hours that run out in about a month:

{{list}}

[Open Clients]({{link}})$cx$, true, 12);
