-- Existing Setups lessons now mirror Audit Setups (one lesson per audit
-- section, keyed ex_<section id>); the earlier placeholder lessons were
-- replaced. Applied as data on 2026-12-22; later audit edits keep them in
-- step (src/lib/existingLessons.ts).
delete from setup_steps
where path = 'existing' and key like 'ex\_%'
  and key in ('ex_billing_organization','ex_global_settings','ex_health_analysis','ex_field_organization','ex_field_setup',
    'ex_smart_block_plan','ex_task_templates','ex_email_templates','ex_document_templates','ex_date_templates',
    'ex_text_templates','ex_field_templates','ex_buyer_form','ex_seller_form','ex_listing_form','ex_property_views',
    'ex_task_views','ex_trigger_views','ex_submission_views','ex_date_views','ex_contacts_views');
