// The OTC Audit checklist: what Josie fills in while auditing an account
// (steps, sections and items), and for each item what the report says.
// Values are saved in the report's `checklist` (item key -> value; an
// item's extra box is saved as `<key>__detail`).

// `reportLabel` is the client's heading when it's been edited in the steps
// builder (Audit Setups); otherwise reportLabel() works it out.
// `noApproval`: a task we can do without the client's approval (it doesn't
// interfere with their setup).
// `instructions`: our team's setup instructions for it (staff only).
export type ChecklistItem = ChecklistItemBase & { reportLabel?: string; noApproval?: boolean; instructions?: string };
type ChecklistItemBase =
  | { key: string; type: "text" | "textarea"; label: string; placeholder?: string; report?: string }
  | { key: string; type: "select"; label: string; options: string[] }
  | { key: string; type: "multiselect"; label: string; options: string[] }
  // Lists every option in the report, checked where selected.
  | { key: string; type: "checklist"; label: string; options: string[] }
  | { key: string; type: "number"; label: string; percent?: boolean }
  // A box to tick. `report` is the recommendation when it's ticked;
  // `detail` is an extra box that appears when it's ticked ({{detail}} in
  // the report is what's typed there).
  | {
      key: string;
      type: "check";
      label: string;
      report?: string;
      detail?: { type: "text" | "textarea" | "multiselect"; label: string; options?: string[] };
    }
  | { key: string; type: "yesno"; label: string; reportYes: string; reportNo: string }
  // A checkbox the report always speaks to: one thing when it's ticked,
  // another when it isn't.
  | { key: string; type: "toggle"; label: string; reportOn: string; reportOff: string }
  // Paste template names (one per line); the duplicates are listed.
  | { key: string; type: "duplicates"; label: string; report: string }
  // Paste template names (one per line); the ones without a prefix like the
  // rest are listed. `report` leads that list; `reportNone` is for when no
  // template has a prefix.
  | { key: string; type: "prefixes"; label: string; report: string; reportNone: string };

// `group` puts sections under one heading as subsections (Organization
// Settings > Contact Roles, Documents, File Roles).
// `id` stays with a section when it's moved (the built-in ones are
// "<step key>:<position>" from when the checklist moved to the database).
export type ChecklistSection = { id?: string; title?: string; group?: string; items: ChecklistItem[] };
export type ChecklistStep = { key: string; title: string; sections: ChecklistSection[] };

const MERGE_FORMATS = [
  "{{merge_field}}",
  "{{merge-field}}",
  "{{merge field}}",
  "[[merge_field]]",
  "[[merge-field]]",
  "[[merge field]]",
  "%merge_field%",
  "%merge-field%",
  "%merge field%",
];

const PLANS = ["Lite ($9)", "Plus ($49)", "Premium ($69)", "Premium+ ($99)", "Grow ($99)", "Pro ($199)", "Scale ($399)"];

// For field sections that hold fields from all over (Critical Details,
// Contract Dates, due days).
const SPREAD_FIELDS =
  "Move these fields into the appropriate field sections (or create sections for them), so they only appear when they're needed and we don't need to overbuild intake form triggers. Instead of triggering individual fields, we'll trigger entire field sections, which avoids long processing times when the intake form is submitted.";

// The checks for one intake form (keys prefixed with its side).
function intakeFormItems(side: string): ChecklistItem[] {
  const items: [string, string, string][] = [
    [
      "not_in_use",
      "Not in use",
      `I think it's important you get your ${side} intake form set up, as it will cut your intake time in half, if not more.`,
    ],
    [
      "all_fields",
      "All fields showing or required",
      "Show and require only the contract and intake fields, to save time filling out the form.",
    ],
    [
      "approval_required",
      "Multiple required Intake Approval fields",
      "Require these fields on the intake form instead, to avoid the extra clicks when they're entered from the approval window. A field that's required on the intake form isn't required again in the approval process.",
    ],
    [
      "documents_on",
      "Documents on",
      "Turn Documents off and add an internal instruction that says \"Add Contract to Documents tab\", so documents are uploaded from the transaction itself. It's best to add them there, because their file roles are already assigned.",
    ],
    [
      "contacts_on",
      "Contacts on",
      "Turn Contacts off and add an internal instruction that says \"Add Contacts to Contacts tab\", so contacts are added from the transaction itself (at least for escrow, title, attorney, co-op agent or any other company). The intake form can't add company details, only contact information.",
    ],
    [
      "no_conditions",
      "No form conditions",
      "Add form conditions, so the form is smaller and only shows the fields that actually need to be entered, instead of every possible field.",
    ],
    [
      "empty_condition",
      "Empty condition",
      "Scan through your form conditions to make sure each one has a dynamic add set.",
    ],
    [
      "fields_in_form_fields",
      "Field(s) used in form fields",
      "Scan through your form conditions to make sure the fields they add dynamically are removed from the form fields, or set in their field settings not to show by default.",
    ],
    [
      "no_triggers",
      "No form triggers",
      "Add form triggers to add the field sections and fields each transaction needs, instead of defaulting all fields, even ones that don't apply. Triggers can also add the templates the transaction needs, so you don't have to add them one by one from the transaction.",
    ],
    [
      "triggers_may_not_pass",
      "Triggers may not pass",
      "Some conditions may keep your triggers from passing. They're listed in red at the top of Form Triggers, so take a look at those and make changes.",
    ],
    [
      "trigger_details",
      "Missing trigger details",
      "Add details to every trigger summarizing what it does, so you can find triggers quickly from Sort Triggers.",
    ],
    [
      "no_action_in_details",
      "No action in trigger details",
      "Add what each trigger adds or removes to its details, so you can find it quickly. For example: \"Sewer = YES, Add Docs & Tasks\".",
    ],
    [
      "no_date_template",
      "No date template",
      "Add a date template trigger at the top of your triggers to calculate dates automatically, instead of adding them by hand each time. It saves time and improves accuracy, since we can set holiday rules instead of relying on manual counting.",
    ],
    [
      "most_on_approval",
      "Most on Approval",
      "Switch these triggers from Form Approved to Form Submitted. Only use Form Approved when the field that drives the condition is filled in after the form is submitted (but before it's approved).",
    ],
    [
      "scattered_executions",
      "Scattered executions",
      "Reorder your triggers so Form Submitted triggers come first and Form Approved triggers come last. It helps processing speed.",
    ],
    [
      "by_trigger_type",
      "Organized by trigger type",
      "Group your triggers by their condition instead of their type, so you can find them quicker when troubleshooting.",
    ],
    [
      "no_field_triggers",
      "No field triggers",
      "Trigger in fields and field sections based on conditions, so only the fields each transaction needs show in it.",
    ],
    [
      "templates_deleted",
      "Template(s) deleted",
      "Expand your triggers and scan them for red text that says \"Please note this template has been deleted and is no longer installable.\" Replace or remove those templates in the triggers.",
    ],
    [
      "task_doc_separate",
      "Task & doc templates separated",
      "Put task and document template triggers for the same condition into one trigger. Separate triggers slow processing, since the system has to read the same condition more than once.",
    ],
    [
      "no_conditional_templates",
      "No conditional task and/or docs",
      "Break your task and document templates into smaller templates, so separate triggers only bring in certain tasks and documents when they're needed.",
    ],
    [
      "template_order",
      "Unnatural template order",
      "If you'd like your document templates in a specific order in the transaction, order their triggers in reverse, from last to first.",
    ],
    [
      "no_internal_instructions",
      "No internal instructions",
      "Good internal instructions are the steps to approving the transaction: for example, updating defaults and settings, adding contacts and documents, verifying date calculations and field triggers, and confirming task and document triggers.",
    ],
    [
      "holiday_settings_na",
      "Date/skip holiday settings are N/A",
      "Set defaults for the date and skip holiday settings, so you don't have to set them in the approval process. Tasks and calculated due dates with their own calculation settings keep them, so this only affects the ones without their own timeframe.",
    ],
    [
      "layout_field_order",
      "Layout matches field order",
      "You can rearrange the intake form layout into the order things appear in your contract, for a smoother intake process. Bring all of the field sections with a green check to the top of the form's layout, and organize them to flow with the contract and intake process.",
    ],
  ];
  return items.map(([key, label, report]) => ({ key: `${side}_intake_${key}`, type: "check", label, report }));
}

const CATEGORY_TIP =
  "Start each category name with 00, 01, 02, 03 and so on, so the categories appear in the order you want them.";

// The template checks shared by email, task and text templates.
function templateBasics(prefix: string, kind: string, findBy: string): ChecklistItem[] {
  return [
    {
      key: `${prefix}_no_categories`,
      type: "check",
      label: "No categories",
      report: `Categorize your ${kind} templates by type (for example General, Inspection, Loan, HOA). ${CATEGORY_TIP}`,
    },
    {
      key: `${prefix}_missing_categories`,
      type: "check",
      label: "Missing categories",
      report: `Review your ${kind} templates and add a category to the ones that are missing one.`,
    },
    {
      key: `${prefix}_missing_prefix`,
      type: "prefixes",
      label: "Template titles missing prefix (paste the template names, one per line)",
      report: `These ${kind} templates don't have a prefix like the rest. Add one to the front of each title, so it's easier to find ${findBy}:`,
      reportNone: `Add a prefix to the front of each ${kind} template title: B (buyer), S (seller), L (listing), and any other client types you use. This makes it easier to find ${findBy}.`,
    },
    {
      key: `${prefix}_unorganized`,
      type: "check",
      label: "Templates unorganized",
      report: `Organize your ${kind} templates by prefix, then by category.`,
    },
    {
      key: `${prefix}_duplicates`,
      type: "duplicates",
      label: "Templates have duplicates (paste the template names, one per line)",
      report: `These ${kind} templates appear more than once. Keep one of each and delete the rest:`,
    },
  ];
}

function mergeCleanup(prefix: string, kind: string): ChecklistItem {
  return {
    key: `${prefix}_needs_cleaning`,
    type: "check",
    label: "Templates need cleaning",
    report: `Some ${kind} templates have merge fields written in these formats: {{detail}}. Clean them up so every template uses the same merge field format and fills in correctly.`,
    detail: { type: "multiselect", label: "Merge field formats found", options: MERGE_FORMATS },
  };
}

export const AUDIT_CHECKLIST: ChecklistStep[] = [
  {
    key: "account",
    title: "Account Details",
    sections: [
      {
        title: "Profile",
        items: [{ key: "missing_contact_info", type: "textarea", label: "Missing contact info" }],
      },
      {
        title: "Billing",
        items: [
          { key: "current_plan", type: "select", label: "Current plan", options: PLANS },
          { key: "recommended_plan", type: "select", label: "Recommended plan", options: PLANS },
          {
            key: "plan_reason",
            type: "textarea",
            label: "Why recommended",
            placeholder: "Why you're recommending this plan",
          },
        ],
      },
      {
        title: "Organization",
        items: [
          { key: "team_members", type: "number", label: "Team members" },
          { key: "team_count", type: "number", label: "Number of teams" },
          {
            key: "one_tc_team",
            type: "check",
            label: "Only 1 TC team",
            report:
              "Create a Listing team for easy filtering in your views. You'll be able to keep all of your listings under one team and your transactions under another.",
          },
          {
            key: "two_tc_teams",
            type: "check",
            label: "Only 2 TC teams (many users)",
            report:
              "On the Listing and Transaction teams, it looks like each user is assigned to every listing and transaction that comes in. I did notice that most transactions are assigned to a few users on your team, though, and I'd like to hear more about how you split team member transactions and responsibilities. If a transaction is assigned to one Lead TC, do the other Lead TCs have tasks they're responsible for? If not, it's best to only assign users to the listing and transaction teams they're actually working in. This gives each user a clean view of only the properties they're part of. Ideally, each Lead TC has their own team, and anyone responsible for tasks under that TC is assigned only that team. Open to Close makes it easy to reorganize users and roles for vacations, sick days and so on, and with the size and structure of your team, this feature could be put to good use.",
          },
          {
            key: "no_user_roles",
            type: "check",
            label: "No user roles (many users)",
            report:
              "If each team member handles their own set of tasks, consider assigning a User Role to each user, then going through your task templates to assign a User Role to each one. This comes in handy when creating custom views for each team member, so they only see the tasks assigned to them. Some teams color-code tasks to split roles and responsibilities. If your team has gone this route, I'd recommend assigning User Roles instead.",
          },
          {
            key: "teams_improvements",
            type: "check",
            label: "Teams can use improvements",
            report: "{{detail}}",
            detail: { type: "textarea", label: "Your team recommendations" },
          },
        ],
      },
    ],
  },
  {
    key: "integrations",
    title: "Integrations",
    sections: [
      {
        items: [
          {
            key: "integrations",
            type: "checklist",
            label: "Current integrations",
            options: ["Google", "Microsoft", "Dotloop", "Stripe", "Follow Up Boss", "SkySlope", "Brokermint", "DocuSign"],
          },
          {
            key: "no_doc_management",
            type: "check",
            label: "No doc management",
            report:
              "Connect Dotloop, SkySlope, Brokermint or DocuSign (whichever your team uses) to avoid downloading and uploading documents or switching sites to manage them. Each integration is different, so it's best to understand its capabilities and benefits before investing time in setting it up.",
          },
        ],
      },
    ],
  },
  {
    key: "settings",
    title: "Global Settings",
    sections: [
      {
        title: "Personal Settings",
        items: [
          {
            key: "timezone",
            type: "select",
            label: "Timezone",
            options: ["HST", "AKDT", "PDT", "MST", "MDT", "CST", "CDT", "EDT", "ADT", "Canada 05"],
          },
          { key: "email_address", type: "select", label: "Email address", options: ["Google", "Microsoft", "Non-API"] },
          {
            key: "no_default_email",
            type: "check",
            label: "No default email",
            report:
              "No default email is set up. I'd recommend setting up the API connection (Google or Microsoft) for a 2-way sync, so the emails you send from Open to Close and the replies you receive stay in sync with your inbox.",
          },
          {
            key: "email_signature_inaccurate",
            type: "check",
            label: "Email signature default is inaccurate",
            report: "Your email signature default may be inaccurate: one or more signatures have not been assigned to a user.",
          },
          {
            key: "phone_numbers_active",
            type: "check",
            label: "Phone numbers active",
            report:
              "Add a sentence to every text template sent to agents saying \"Please do not reply.\" Texts are best for outgoing messages only: incoming messages won't attach to a specific property, which creates confusion and extra back-and-forth to figure out which property an agent meant.",
          },
        ],
      },
      {
        title: "Application Settings",
        items: [
          {
            key: "health_bar_hidden",
            type: "check",
            label: "Property table's health bar is hidden",
            report:
              "Show the health bar on the property table. The goal is to work directly from the property table instead of jumping in and out of transactions to complete tasks, send emails and manage documents.",
          },
          {
            key: "no_notification_summary",
            type: "check",
            label: "No Text notification/summary",
            report:
              "Review and confirm these are the notification settings you'd like as your defaults. If you're not receiving a notification when a user sends a message, I'd recommend receiving a daily summary, or vice versa.",
          },
        ],
      },
      {
        title: "Contact Roles",
        group: "Organization Settings",
        items: [
          {
            key: "contact_roles_unorganized",
            type: "check",
            label: "Contact roles are unorganized",
            report:
              "Organize your contact roles with the primary parties to the transaction first, then the remaining contacts in alphabetical order.",
          },
          {
            key: "missing_cc_roles",
            type: "check",
            label: "Missing CC on roles",
            report:
              "Review your contact roles and add a \"CC on (Contact Role)\" role for any contact who may have someone outside the contract or transaction that needs to be copied on all transaction emails. For example, CC on Buyer may be a son, a partner who isn't on the contract, or a POA. A title officer or lender may also have an assistant who should be copied. Once these are set up, add the roles in bulk to your email templates in the Template Editor.",
          },
          {
            key: "contact_role_recommendations",
            type: "check",
            label: "Contact role recommendations",
            report: "{{detail}}",
            detail: { type: "textarea", label: "Your contact role recommendations" },
          },
        ],
      },
      {
        title: "Documents",
        group: "Organization Settings",
        items: [
          {
            key: "documents_trigger_file_role",
            type: "toggle",
            label: "Documents trigger file role is yes",
            reportOn:
              "Documents trigger file role is set to yes. It's best to use this only if documents are not being added to Open to Close.",
            reportOff:
              "Documents trigger file role is set to no. It's best to use this only if documents are always being added to Open to Close.",
          },
          {
            key: "broker_signed_button",
            type: "check",
            label: "Broker signed button",
            report: "Remove the Broker Signed button, and create a custom button only if it's truly necessary.",
          },
          {
            key: "file_sorting_alphabetical",
            type: "check",
            label: "File sorting is alphabetical",
            report: "Change file sorting from alphabetical to user sorted.",
          },
        ],
      },
      {
        title: "File Roles",
        group: "Organization Settings",
        items: [
          {
            key: "file_role_recommendations",
            type: "check",
            label: "File role recommendations",
            report: "{{detail}}",
            detail: { type: "textarea", label: "Your file role recommendations" },
          },
        ],
      },
      {
        title: "Intake Forms",
        items: [
          {
            key: "intake_validation_disabled",
            type: "check",
            label: "Intake form stage validation disabled",
            report:
              "Enable intake form stage validation so important contract details aren't missed, and so your form triggers and conditions work as intended.",
          },
        ],
      },
    ],
  },
  {
    key: "health",
    title: "Run Account Health Analysis",
    sections: [
      {
        items: [
          {
            key: "not_account_owner",
            type: "check",
            label: "Not account owner",
            report:
              "This analysis couldn't be run because we weren't given access to the Account Owner's profile. Have the account owner log in to their account to run this report.",
          },
        ],
      },
      {
        items: [
          { key: "health_score", type: "number", label: "Health score", percent: true },
          { key: "health_status", type: "select", label: "Health status", options: ["Cluttered"] },
          { key: "open_properties", type: "number", label: "Open properties" },
          { key: "open_triggers", type: "number", label: "Open triggers" },
          { key: "open_tasks", type: "number", label: "Open tasks" },
          { key: "cleanup_count", type: "number", label: "Things to clean up" },
        ],
      },
    ],
  },
  {
    key: "fields",
    title: "Fields",
    sections: [
      {
        title: "Field Groups",
        items: [
          {
            key: "address_group",
            type: "check",
            label: "Address/Intake field group present",
            report:
              "Move the Address field group's fields into the Transaction field group. If you have an address/intake field group, move its fields into the Transaction field group as well. It cleans up your field groups and saves jumping from group to group for information.",
          },
          {
            key: "commission_group",
            type: "check",
            label: "Commission field group present",
            report:
              "Archive the commission fields you don't need, and move the ones you do into the appropriate groups (for example, Commission and Referral).",
          },
          {
            key: "no_listing_group",
            type: "check",
            label: "No Listing Details field group",
            report:
              "Put your listing management fields into their own Listing Details field group, so that service stays clean and separate. This is only needed if you offer listing management.",
          },
          {
            key: "no_archived_group",
            type: "check",
            label: "No Archived field group",
            report:
              "Create a field group called Archived Fields, with an Archived field section, and move the fields you don't use into it. This cleans up your active field groups, so only the fields you actually use are there and your main views aren't cluttered.",
          },
        ],
      },
      {
        title: "Field Sections",
        items: [
          {
            key: "unnatural_section_order",
            type: "check",
            label: "Unnatural order",
            report:
              "You can use the intake form layout to change how field sections appear in the intake form, but it's best to order your field sections in the order they happen in the transaction. For example, loan details may be at the top of the contract but don't actually happen until later in the transaction. Place each field section where it belongs in the field editor, then rearrange the layout in the intake form. It makes both intake and the transaction process much smoother.",
          },
          {
            key: "critical_details_section",
            type: "check",
            label: "Critical Details section",
            report: `We can set default priorities for these details, so they show in the health bar under Fields. ${SPREAD_FIELDS}`,
          },
          {
            key: "contract_dates_section",
            type: "check",
            label: "Contract Dates section",
            report: `You can see an isolated list of dates with the Timeline button in a transaction, and create snapshots in the Upcoming Dates pipeline to see those dates across multiple transactions. ${SPREAD_FIELDS}`,
          },
          {
            key: "due_days_section",
            type: "check",
            label: "Calculated due days section",
            report: `It's best to keep due days in the appropriate field sections, for better control of what comes into the transaction after the intake form is submitted. They should sit at the bottom of those sections, which also helps the field order match your contract and keeps like fields together, instead of jumping around during intake to find ungrouped fields. ${SPREAD_FIELDS}`,
          },
          {
            key: "missing_conditional_sections",
            type: "check",
            label: "Missing conditional sections",
            report:
              "Splitting larger field sections, and grouping their fields by condition into their own sections, saves time building triggers: we trigger the section instead of each field. It also cuts intake processing time, so intake is much quicker. Add field sections to the appropriate field group, move those fields into them, then reorder them to match your contract.",
          },
          {
            key: "hidden_field_sections",
            type: "check",
            label: "Hidden field sections",
            report: "Move these sections to the Archived field group, since they're unused. It helps cut down the clutter.",
          },
        ],
      },
      {
        title: "Fields",
        items: [
          {
            key: "tx_fields_multiple_groups",
            type: "check",
            label: "Transaction fields are in multiple field groups",
            report: "Move and organize all of your transaction fields into the Transaction Details field group.",
          },
          {
            key: "hidden_fields_unarchived",
            type: "check",
            label: "Hidden fields unarchived",
            report: "Move hidden fields into an Archived field section.",
          },
          {
            key: "year_built_field",
            type: "check",
            label: "Year built field",
            report:
              "If lead-based paint is the only reason you enter the year built, replace it with a Lead-Based Paint Yes/No choice field. It saves time entering data you don't need.",
          },
          {
            key: "no_days_fields",
            type: "check",
            label: "No days fields",
            report:
              "Create days fields for all of the due dates that are calculated by a number of days. This can be a blank line in your contract for a number of days (for example, the inspection period can be X days after the contract date). You can also use them internally when the number isn't on the contract (for example, scheduling the final walkthrough 3 days before the closing date). Then a date template can calculate those dates for you, instead of you counting and entering them by hand on every transaction.",
          },
          {
            key: "days_fields_not_bottom",
            type: "check",
            label: "Days fields are not at the bottom",
            report: "Move the due days fields to the bottom of their field sections, so the important fields stay at the top.",
          },
          {
            key: "text_areas_not_bottom",
            type: "check",
            label: "Text areas not below due days or at the bottom",
            report:
              "Move text area fields to the bottom of their field sections, below the due days. They're larger boxes and leave an unnecessary gap in your field sections.",
          },
          {
            key: "contact_detail_fields",
            type: "check",
            label: "Contact details as fields",
            report:
              "Instead of adding contact details as fields, it's best to add an intake form internal instruction reminding you to add the contact. It avoids entering the same information twice. For example, an HOA Yes/No field can add the internal instruction \"Add HOA Company to Contacts\", where you can pick from your stored HOA companies and their contact info, instead of a field that's defaulted or conditionally appears for you to type the HOA company's name. The same goes for contacts like Home Warranty, Title and Escrow.",
          },
          {
            key: "yes_no_not_status",
            type: "check",
            label: "Yes/No fields instead of status",
            report:
              "Choice fields for Yes/No answers can become status fields, to save space and keep progress in one field. For example, an Appraisal Yes/No field can become Appraisal with Need (for yes) and N/A (for no), then take your other appraisal Yes/No fields as options, like Requested, Ordered, Scheduled, Complete, Appraised and Under Value. Review your Yes/No fields to see where merging them makes sense.",
          },
          {
            key: "yes_no_and_status",
            type: "check",
            label: "Y/N and status fields",
            report:
              "Merge your Yes/No fields into their matching status fields by adding the Yes and No answers as status options. For example, Well Inspection's Yes/No question can merge into Well Inspection Status by adding \"Needs Inspection\" as the Yes option and \"Not Applicable\" as the No option. This makes room in your Workflow Fields and Intake Form, and keeps everything about that inspection in one place.",
          },
        ],
      },
    ],
  },
  {
    key: "smart_blocks",
    title: "Smart Blocks",
    sections: [
      {
        title: "Smart Blocks",
        items: [
          {
            key: "sb_few",
            type: "check",
            label: "No/few Smart Blocks",
            report:
              "Build Smart Blocks to cut down the time it takes to send emails. Adding conditional wording to your email templates means you don't have to edit each email to customize it: just review and send.",
          },
          {
            key: "sb_no_categories",
            type: "check",
            label: "No SB categories",
            report:
              "Create Smart Block categories to organize your Smart Blocks, so cleanups and updates are much easier.",
          },
          {
            key: "sb_no_prefixes",
            type: "check",
            label: "No SB prefixes",
            report:
              "Add a B/S/L prefix to your Smart Block names, so you know which transaction types each one is used in.",
          },
          {
            key: "sb_turned_off",
            type: "check",
            label: "SBs are turned off",
            report:
              "Review your Smart Blocks that are turned off: turn on the ones you'd like to use, and delete the rest to clean up the space.",
          },
          {
            key: "sb_missing_categories",
            type: "check",
            label: "Missing categories",
            report:
              "Review your Smart Blocks and add a category to the ones that are missing one.",
          },
          {
            key: "sb_no_contact_loops",
            type: "check",
            label: "No contact loops",
            report:
              "Build Contact Loops to clean up how multiple contacts in the same role show when you send contact information to the parties.",
          },
          {
            key: "sb_no_timeline",
            type: "check",
            label: "No timeline SBs",
            report:
              "If you use a Transaction Timeline in your email templates, create a Smart Block for each conditional date.",
          },
          {
            key: "sb_no_documents",
            type: "check",
            label: "No document SBs",
            report:
              "If you use a Document Request Checklist in your email templates, create a Smart Block for each conditional document.",
          },
        ],
      },
      {
        title: "Smart Block Groups",
        items: [
          {
            key: "sbg_none",
            type: "check",
            label: "No SBGs",
            report:
              "Create Smart Block Groups for your Transaction Timeline and/or Document Request Checklist.",
          },
          {
            key: "sbg_no_categories",
            type: "check",
            label: "No SBG categories",
            report:
              "Create Smart Block Group categories to organize your Smart Block Groups, so cleanups and updates are much easier.",
          },
          {
            key: "sbg_no_prefixes",
            type: "check",
            label: "No SBG prefixes",
            report:
              "Add a B/S/L prefix to your Smart Block Group names, so you know which transaction types each one is used in.",
          },
          {
            key: "sbg_turned_off",
            type: "check",
            label: "SBGs are turned off",
            report:
              "Review your Smart Block Groups that are turned off: turn on the ones you'd like to use, and delete the rest to clean up the space.",
          },
          {
            key: "sbg_missing_categories",
            type: "check",
            label: "Missing categories",
            report:
              "Review your Smart Block Groups and add a category to the ones that are missing one.",
          },
        ],
      },
    ],
  },
  {
    key: "templates",
    title: "Templates",
    sections: [
      {
        title: "Task Templates",
        items: [
          ...templateBasics("task", "task", "task templates that have the correct email templates"),
          {
            key: "task_needs_cleaning",
            type: "check",
            label: "Templates need cleaning",
            report:
              "Break your task templates up into categories (for example General, Inspection, Loan, HOA) so you can assign and trigger tasks on the transactions they actually apply to.",
          },
          {
            key: "task_missing_triggers",
            type: "check",
            label: "Tasks are missing triggers",
            report:
              "Scan your tasks for any missing triggers, then create task triggers and assign email templates, so sending an email isn't an extra manual step from the transaction.",
          },
          {
            key: "task_missing_due_dates",
            type: "check",
            label: "Tasks are missing due dates",
            report:
              "Scan your tasks for any missing a due date and assign one, so tasks don't sit in \"Unscheduled\" within the transaction.",
          },
          {
            key: "task_no_critical",
            type: "check",
            label: "No milestone tasks",
            report:
              "This feature is great for filtering tasks from the transaction or task pipeline. While Open to Close built it to track your milestones, it's best used for critical tasks: the ones you should complete first thing in the morning, so important deadlines, reminders and tasks aren't accidentally pushed to the end of the day. The goal is to batch these tasks with a \"Critical Tasks\" snapshot in your Task Pipeline, so you aren't distracted by non-critical tasks that can wait until the afternoon.",
          },
          {
            key: "task_milestone_overuse",
            type: "check",
            label: "Overuse of milestone tasks",
            report:
              "You may be overusing your milestone tasks. This feature is great for filtering tasks from the transaction or task pipeline. While Open to Close built it to track your milestones, it's best used for critical tasks: the ones you should complete first thing in the morning, so important deadlines, reminders and tasks aren't accidentally pushed to the end of the day. The goal is to batch these tasks with a \"Critical Tasks\" snapshot in your Task Pipeline, so you aren't distracted by non-critical tasks that can wait until the afternoon.",
          },
          {
            key: "task_no_child",
            type: "check",
            label: "No child tasks",
            report:
              "Read through your tasks and due dates to see where a process would work better as a parent and child task instead of a due date.\n\nFor example: {{detail}}",
            detail: { type: "textarea", label: "Task template and task name(s) where a child task would help" },
          },
          { key: "task_other", type: "textarea", label: "Other task template suggestions" },
        ],
      },
      {
        title: "Email Templates",
        items: [
          ...templateBasics("email", "email", "email templates that have the correct To, CC and BCC contact roles"),
          mergeCleanup("email", "email"),
          { key: "email_other", type: "textarea", label: "Other email template suggestions" },
        ],
      },
      {
        title: "Document Templates",
        items: [
          {
            key: "doc_not_in_use",
            type: "check",
            label: "Not in use",
            report:
              "It looks like you may not be using this feature, and it may be for a good reason. I'd want to hear more about your document management process before recommending you spend time setting this up.",
          },
          {
            key: "doc_no_categories",
            type: "check",
            label: "No categories",
            report: `Categorize your document templates by client type (for example Transaction, Buyer, Seller, Listing). ${CATEGORY_TIP}`,
          },
          {
            key: "doc_missing_categories",
            type: "check",
            label: "Missing categories",
            report: "Review your document templates and add a category to the ones that are missing one.",
          },
          {
            key: "doc_missing_prefix",
            type: "prefixes",
            label: "Template titles missing prefix (paste the template names, one per line)",
            report: "These document templates don't have a prefix like the rest. Add one to the front of each title, so they're easier to find:",
            reportNone:
              "Add a prefix to the front of each document template title: G (general), T (transaction), B (buyer), S (seller), L (listing), and any other client types you use. This makes them easier to find.",
          },
          {
            key: "doc_unorganized",
            type: "check",
            label: "Templates unorganized",
            report: "Organize your document templates by prefix, then by most used.",
          },
          {
            key: "doc_duplicates",
            type: "duplicates",
            label: "Templates have duplicates (paste the template names, one per line)",
            report: "These document templates appear more than once. Keep one of each and delete the rest:",
          },
          {
            key: "doc_needs_cleaning",
            type: "check",
            label: "Templates need cleaning",
            report:
              "Break your document templates up into categories (for example General, Inspection, Loan, HOA) so you can assign and trigger them on the transactions they actually apply to.",
          },
          {
            key: "doc_missing_file_roles",
            type: "check",
            label: "Docs are missing file roles",
            report:
              "Scan your documents for any missing file roles and create or assign them, so attaching documents to email templates isn't an extra step when sending emails from the transaction. Once file roles are assigned, go through your email templates and attach documents to the emails that should include them.",
          },
          {
            key: "doc_no_excluded",
            type: "check",
            label: "No excluded docs",
            report:
              "Mark internal documents with EX where needed, so agent and client portals don't expose them.",
          },
          { key: "doc_other", type: "textarea", label: "Other document template suggestions" },
        ],
      },
      {
        title: "Date Templates",
        items: [
          {
            key: "date_not_in_use",
            type: "check",
            label: "Not in use",
            report:
              "It looks like you're not using this feature. It's a pretty big time and error saver, so I'd definitely want to look at implementing date templates soon.",
          },
          {
            key: "date_multiple",
            type: "check",
            label: "Multiple date templates",
            report:
              "Clean up your date templates. Only one date template can be applied to a transaction at a time, so you shouldn't need many. The only time you'd use more than a Pending or Listing template is for construction, land or compliance-only deals, where fewer or different dates need to calculate automatically.",
          },
          {
            key: "date_days_fields_missing",
            type: "check",
            label: "Days fields missing",
            report:
              "We found one or more Due Days fields that don't have a date template calculation. Search for \"days\" in the Field Editor (Ctrl + F) and set up the calculations in the date templates that need them.",
          },
          { key: "date_other", type: "textarea", label: "Other date template suggestions" },
        ],
      },
      {
        title: "Text Templates",
        items: [
          {
            key: "text_not_in_use",
            type: "check",
            label: "Not in use",
            report:
              "It looks like you may not be using this feature. I think it's great for one-way communications, like deadline reminders and sharing important information that doesn't require a response.",
          },
          ...templateBasics("text", "text", "text templates that go to the correct contact roles"),
          mergeCleanup("text", "text"),
          { key: "text_other", type: "textarea", label: "Other text template suggestions" },
        ],
      },
      {
        title: "Message Templates",
        items: [],
      },
      {
        title: "Field Templates",
        items: [
          {
            key: "field_templates_used",
            type: "check",
            label: "There are field templates",
            report:
              "Move away from field templates and create intake form triggers to apply the right fields instead. No two transactions are the same, and applying one field template across many transactions leaves you missing important information or adding fields you don't need.",
          },
          { key: "field_other", type: "textarea", label: "Other field template suggestions" },
        ],
      },
      {
        title: "Trigger Templates",
        items: [],
      },
      {
        title: "Property Templates",
        items: [],
      },
    ],
  },
  {
    key: "intake",
    title: "Intake Form",
    sections: [
      {
        title: "Templates",
        items: [
          {
            key: "intake_one_bs_form",
            type: "check",
            label: "One B/S transaction form",
            report:
              "Clone your intake form and split it into separate buyer and seller intake forms, so each can trigger the right templates. It's possible to make one form work, but every trigger would need a client type condition and you'd need twice as many triggers, which can slow down intake form processing.",
          },
          {
            key: "intake_multiple_listing",
            type: "check",
            label: "Multiple listing templates",
            report:
              "Merge your listing intake forms into one, and add a choice field with the different types, so each type only shows the fields it needs.",
          },
          {
            key: "intake_multiple_transaction",
            type: "check",
            label: "Multiple transaction templates",
            report:
              "Merge your transaction intake forms, and add choice fields with the different types, so each type only shows the fields it needs. For example, commercial and mobile home intake forms can be merged, since many of their fields are similar.",
          },
        ],
      },
      { title: "Buyer Intake Form", items: intakeFormItems("buyer") },
      { title: "Seller Intake Form", items: intakeFormItems("seller") },
      { title: "Listing Intake Form", items: intakeFormItems("listing") },
    ],
  },
  {
    key: "views",
    title: "Views",
    sections: [
      {
        title: "Dashboard View",
        items: [
          {
            key: "view_no_dashboard",
            type: "check",
            label: "No dashboard",
            report:
              "Add Property History, Intake Form Submissions, Triggers by Property and Property Notifications to your dashboard.",
          },
        ],
      },
      {
        title: "Properties View",
        items: [
          {
            key: "view_no_pending_table",
            type: "check",
            label: "No Pending table",
            report:
              'Create a table called "Transactions/Pending" with important details like deadlines and agent info, to review your transactions in one place. Ideally, you\'ll use it for day-to-day transaction coordination instead of going into each transaction, since the health bar and all the transaction details can be opened from this view.',
          },
          {
            key: "view_no_listings_table",
            type: "check",
            label: "No Listings table",
            report:
              'Create a table called "Listings" with important details like deadlines and agent and seller info, to review your listings in one place. Ideally, you\'ll use it for day-to-day transaction coordination instead of going into each listing, since the health bar and all the listing details can be opened from this view.',
          },
          {
            key: "view_no_closed_table",
            type: "check",
            label: "No Closed table",
            report:
              'Create a table called "Closed" with important details like the contract and closing dates and agent info, to keep your closed transactions in one place, away from your pending ones.',
          },
          {
            key: "view_no_terminated_table",
            type: "check",
            label: "No Terminated table",
            report:
              'Create a table called "Terminated/Cancelled" with important details like the contract date, termination date and reason, and agent info, to review your terminated transactions in one place, away from your pending and closed ones.',
          },
          {
            key: "view_tables_no_segments",
            type: "check",
            label: "Tables without segments",
            report:
              "Create table segments. Tables are great for the important details you want easy access to, and segments let you dig deeper into those properties. For example, your Transactions/Pending table may show deadlines and agent info, and segments can filter for specific agents, reporting data, inspection dates and details, commission breakdowns and more.",
          },
          {
            key: "view_properties",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Tasks View",
        items: [
          {
            key: "view_tasks_no_snapshots",
            type: "check",
            label: "No snapshots",
            report:
              'Add a snapshot called "Tasks Due" to see all of the tasks due in the next 3 days.',
          },
          {
            key: "view_tasks_no_pending",
            type: "check",
            label: "No Pending snapshot",
            report:
              'Add a snapshot called "Pending Tasks" to see all of the transaction tasks due in the next week.',
          },
          {
            key: "view_tasks_no_listings",
            type: "check",
            label: "No Listings snapshot",
            report:
              'Add a snapshot called "Listing Tasks" to see all of the listing tasks due in the next week.',
          },
          {
            key: "view_tasks_no_critical",
            type: "check",
            label: "No Milestone snapshot",
            report:
              'Add a snapshot called "Milestone Tasks" that filters for your milestone tasks, so you can see the critical tasks to complete first thing in the morning in one place.',
          },
          {
            key: "view_tasks",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Triggers View",
        items: [
          {
            key: "view_triggers_no_snapshots",
            type: "check",
            label: "No snapshots",
            report:
              'Add a snapshot called "Triggers Due" to see all of the triggers due in the next 3 days.',
          },
          {
            key: "view_triggers_no_errors",
            type: "check",
            label: "No Triggers with Errors snapshot",
            report:
              'Add a snapshot called "Triggers with Error(s)" to make sure no triggers get stuck and go unsent.',
          },
          {
            key: "view_triggers",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Submissions View",
        items: [
          {
            key: "view_submissions_no_snapshots",
            type: "check",
            label: "No snapshots",
            report:
              'Create a snapshot called "Intake Submissions" to see all of your submissions in one place.',
          },
          {
            key: "view_submissions",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Dates View",
        items: [
          {
            key: "view_dates_no_snapshots",
            type: "check",
            label: "No snapshots",
            report:
              'Create a snapshot called "Upcoming Dates" to see the upcoming deadlines for all of your transactions in one place.',
          },
          {
            key: "view_dates",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Contacts View",
        items: [
          {
            key: "view_contacts_no_snapshots",
            type: "check",
            label: "No snapshots",
            report:
              'Create a snapshot called "All Contacts" to see and search all of your contacts.',
          },
          {
            key: "view_contacts_duplicates",
            type: "check",
            label: "Duplicate contacts",
            report:
              "Sort your contacts by name and scan through them to merge any duplicates.",
          },
          {
            key: "view_contacts_no_connections",
            type: "check",
            label: "No contact connections",
            report:
              "Add assistants as connections to your main contacts, to save time adding them by hand. Contact connections aren't added when the main contact is entered through the intake form, so turn Contacts off in your intake form to take advantage of this feature.",
          },
          {
            key: "view_contacts",
            type: "textarea",
            label: "Other recommendations",
          },
        ],
      },
      {
        title: "Reports View",
        items: [
          { key: "view_reports", type: "textarea", label: "Recommendations" },
        ],
      },
    ],
  },
];

export type ChecklistValues = Record<string, string | boolean | string[]>;

// Template names that appear more than once (ignoring case and spacing),
// each listed once in the form first seen.
// `skip`: the ones unticked, left out of the report.
export function duplicateNames(text: string, skip: string[] = []): string[] {
  return duplicateGroups(text)
    .filter((g) => !skip.includes(g.name))
    .map((g) => `${g.name} (${g.count}x)`);
}

// A template name for comparing: case, spacing, dashes and punctuation
// aside, and without copy markers ("Copy of …", "… (copy)", "… (2)").
function sameName(name: string) {
  return name
    .toLowerCase()
    .replace(/^copy of\s+/, "")
    .replace(/[\s-]*(?:\(\s*copy\s*\d*\s*\)|-\s*copy(?:\s*\d+)?|\(\s*\d+\s*\))\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Names pasted one per line, grouped where they're the same template.
export function duplicateGroups(text: string) {
  const seen = new Map<string, { name: string; count: number; variants: string[] }>();
  for (const name of pastedNames(text)) {
    const k = sameName(name) || name.toLowerCase();
    const e = seen.get(k);
    if (e) {
      e.count++;
      if (!e.variants.includes(name)) e.variants.push(name);
    } else seen.set(k, { name, count: 1, variants: [name] });
  }
  return [...seen.values()].filter((e) => e.count > 1);
}

// Pasted names, one per line, without list bullets or numbering.
export const pastedNames = (text: string) =>
  text
    .split("\n")
    .map((l) =>
      l
        .replace(/^\s*(?:[*•·▪◦]|\d+[.)])\s+/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

export const nameCount = (text: string) => pastedNames(text).length;

// Template title prefixes: "B - Name", "B: Name", "B | Name", "(B) Name",
// "[B] Name" or "B Name", where the B can be a client type spelled out
// ("(Buyer)") or a short code.
const PREFIX_WORDS = new Set(
  "buyer buyers seller sellers listing listings dual both all general gen transaction transactions trans rental rentals lease landlord tenant referral commercial internal admin team agent new construction".split(" "),
);
const PREFIX_FORMATS = {
  paren: { re: /^\(\s*([^()]{1,24}?)\s*\)\s*\S/, show: (t: string) => `(${t}) Name` },
  bracket: { re: /^\[\s*([^[\]]{1,24}?)\s*\]\s*\S/, show: (t: string) => `[${t}] Name` },
  // Text before a ")" with no "(" ("B/S) Name", "SPANISH B INTRO) Name").
  close: { re: /^([^()[\]]{1,24}?)\s*\)\s*\S/, show: (t: string) => `${t}) Name` },
  dash: { re: /^([A-Za-z][A-Za-z/&+]{0,23})\s*[-–—]\s*\S/, show: (t: string) => `${t} - Name` },
  colon: { re: /^([A-Za-z][A-Za-z/&+]*(?:\s+[A-Za-z][A-Za-z/&+]*){0,3})\s*:\s*\S/, show: (t: string) => `${t}: Name` },
  pipe: { re: /^([A-Za-z][A-Za-z/&+]{0,23})\s*\|\s*\S/, show: (t: string) => `${t} | Name` },
  bare: { re: /^([A-Z]{1,2}|[A-Z]\/[A-Z])\s+\S/, show: (t: string) => `${t} Name` },
  // A client type word or other consistent first word ("Buyer Welcome",
  // "Seller Intake"): counts as a prefix whatever style the rest use.
  word: { re: /^([A-Za-z]+)\s+\S/, show: (t: string) => `${t} Name` },
} as const;
type PrefixFormat = keyof typeof PREFIX_FORMATS;

// A short code ("B", "BS", "B/S", "LL") or a client type word.
const looksLikePrefix = (t: string) => /^[A-Za-z]{1,3}$|^[A-Za-z][/&+][A-Za-z]$/.test(t) || PREFIX_WORDS.has(t.toLowerCase());

function titlePrefix(name: string): { format: PrefixFormat; token: string } | null {
  for (const format of Object.keys(PREFIX_FORMATS) as PrefixFormat[]) {
    const m = name.match(PREFIX_FORMATS[format].re);
    if (!m) continue;
    const token = m[1].trim();
    // Anything in brackets at the start ("(Buyer Agent)") is a prefix, and
    // so is a few words before a ")" ("B NEW BUILD INTRO)").
    const bracketed =
      ((format === "paren" || format === "bracket") && token.split(/\s+/).length <= 3) ||
      (format === "close" && token.split(/\s+/).length <= 4);
    // Before a ":", a few short codes or capitalized words ("SPANISH B/S:"),
    // but not the start of a title ("Request for Update:").
    const codes =
      format === "colon" &&
      token.length <= 24 &&
      token.split(/\s+/).every((w) => looksLikePrefix(w) || /^[A-Z][A-Z/&+]*$/.test(w));
    if (format === "word") {
      if (PREFIX_WORDS.has(token.toLowerCase())) return { format, token };
      continue;
    }
    if (bracketed || codes || looksLikePrefix(token)) return { format, token };
  }
  return null;
}

// The format most titles use, and the titles that don't use it (no prefix,
// or a different style).
export function prefixCheck(text: string) {
  const names = pastedNames(text);
  const found = names.map((name) => ({ name, prefix: titlePrefix(name) }));
  // Titles with no other prefix that start with the same word, three or
  // more times ("Inspection Reminder", "Inspection Update"), are using that
  // word as their prefix.
  const firstWords = new Map<string, number>();
  for (const f of found) {
    const w = !f.prefix && f.name.match(/^([A-Za-z]{2,})\s+\S/)?.[1].toLowerCase();
    if (w) firstWords.set(w, (firstWords.get(w) ?? 0) + 1);
  }
  for (const f of found) {
    const w = !f.prefix && f.name.match(/^([A-Za-z]{2,})\s+\S/)?.[1];
    if (w && (firstWords.get(w.toLowerCase()) ?? 0) >= 3) f.prefix = { format: "word", token: w };
  }
  const counts = new Map<PrefixFormat, number>();
  for (const f of found) if (f.prefix) counts.set(f.prefix.format, (counts.get(f.prefix.format) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  if (!main) return { count: names.length, style: null, missing: [] as { name: string; reason: string }[] };
  const tokens = new Map<string, number>();
  for (const f of found) if (f.prefix?.format === main) tokens.set(f.prefix.token, (tokens.get(f.prefix.token) ?? 0) + 1);
  const example = [...tokens.entries()].sort((a, b) => b[1] - a[1])[0][0];
  // A three-letter word used once ("HOA - Request Docs") is more likely
  // the start of the name than a prefix.
  const real = (p: { format: PrefixFormat; token: string } | null) =>
    !!p && !(/^[A-Za-z]{3}$/.test(p.token) && !PREFIX_WORDS.has(p.token.toLowerCase()) && (tokens.get(p.token) ?? 0) < 2);
  const missing = found
    // A word prefix ("Seller Intake") is fine next to any other style.
    .filter((f) => f.prefix?.format !== "word")
    .filter((f) => f.prefix?.format !== main || !real(f.prefix))
    .map((f) => ({ name: f.name, reason: f.prefix?.format !== main && real(f.prefix) ? "different style" : "no prefix" }));
  return { count: names.length, style: PREFIX_FORMATS[main].show(example), missing };
}

// What the client's report calls each item: a to-do for recommendations,
// "Your …" for facts. null leaves it out of the report. The checklist form
// keeps its own labels.
const REPORT_LABELS: Record<string, string | null> = {
  missing_contact_info: null,
  current_plan: "Your current plan",
  recommended_plan: "Recommended plan",
  plan_reason: "Reason for recommendation",
  team_members: "# of team members",
  team_count: "# of teams",
  one_tc_team: "Separate your TC and listing teams",
  two_tc_teams: "Assign users only to the teams they work in",
  no_user_roles: "Assign user roles",
  no_doc_management: "Connect your document management",
  no_notification_summary: "Review your notification and summary settings",
  missing_cc_roles: "Add CC contact roles",
  teams_improvements: "Improve your teams",
  integrations: "Your current integrations",
  timezone: "Your time zone",
  email_address: "Your email provider",
  no_default_email: "Set up a 2-way email sync",
  email_signature_inaccurate: "Check your email signature defaults",
  phone_numbers_active: "Use your Twilio number for outgoing texts only",
  health_bar_hidden: "Show the health bar on your property table",
  contact_roles_unorganized: "Organize your contact roles",
  contact_role_recommendations: "Update your contact roles",
  documents_trigger_file_role: "Review the documents trigger file role setting",
  broker_signed_button: "Update the broker signed button setting",
  file_sorting_alphabetical: "Change how your files are sorted",
  file_role_recommendations: "Update your file roles",
  intake_validation_disabled: "Enable intake form stage validation",
  not_account_owner: "Run the Health Analysis",
  health_score: "Your health score",
  health_status: "Your health status",
  open_properties: "Open properties",
  open_triggers: "Open triggers",
  open_tasks: "Open tasks",
  cleanup_count: "Things to clean up",
  address_group: "Move your Address/Intake field group's fields",
  commission_group: "Clean up your Commission field group",
  no_listing_group: "Create a Listing Details field group",
  no_archived_group: "Create an Archived Fields field group",
  unnatural_section_order: "Order your field sections by the transaction process",
  critical_details_section: "Spread out your Critical Details fields",
  contract_dates_section: "Spread out your Contract Dates fields",
  due_days_section: "Move your due days into their field sections",
  missing_conditional_sections: "Add conditional field sections",
  hidden_field_sections: "Archive your hidden field sections",
  tx_fields_multiple_groups: "Keep your transaction fields in one field group",
  hidden_fields_unarchived: "Archive your hidden fields",
  year_built_field: "Replace the Year Built field",
  no_days_fields: "Add days fields for your calculated due dates",
  days_fields_not_bottom: "Move days fields to the bottom of their sections",
  text_areas_not_bottom: "Move text areas to the bottom of their sections",
  contact_detail_fields: "Replace contact detail fields with internal instructions",
  yes_no_not_status: "Turn Yes/No fields into status fields",
  yes_no_and_status: "Merge Yes/No fields into their status fields",
  task_needs_cleaning: "Break up your task templates by category",
  task_missing_triggers: "Add task triggers",
  task_missing_due_dates: "Add due dates to your tasks",
  task_no_critical: "Use milestone tasks for your critical tasks",
  task_milestone_overuse: "Save milestone tasks for your critical tasks",
  task_no_child: "Use parent and child tasks",
  doc_needs_cleaning: "Break up your document templates by category",
  doc_missing_file_roles: "Add file roles to your document templates",
  doc_no_excluded: "Mark your internal documents as excluded",
  sb_few: "Build Smart Blocks",
  sb_no_categories: "Add Smart Block categories",
  sb_no_prefixes: "Add prefixes to your Smart Blocks",
  sb_turned_off: "Review the Smart Blocks that are turned off",
  sb_missing_categories: "Categorize your Smart Blocks",
  sb_no_contact_loops: "Build Contact Loops",
  sb_no_timeline: "Add timeline Smart Blocks",
  sb_no_documents: "Add document Smart Blocks",
  sbg_none: "Build Smart Block Groups",
  sbg_no_categories: "Add Smart Block Group categories",
  sbg_no_prefixes: "Add prefixes to your Smart Block Groups",
  sbg_turned_off: "Review the Smart Block Groups that are turned off",
  sbg_missing_categories: "Categorize your Smart Block Groups",
  date_days_fields_missing: "Add calculations for your Due Days fields",
  date_multiple: "Clean up your date templates",
  field_templates_used: "Replace field templates with intake form triggers",
  intake_one_bs_form: "Split your buyer and seller intake forms",
  intake_multiple_listing: "Merge your listing intake forms",
  intake_multiple_transaction: "Merge your transaction intake forms",
  view_no_dashboard: "Set up your dashboard",
  view_no_pending_table: "Create a Transactions/Pending table",
  view_no_listings_table: "Create a Listings table",
  view_no_closed_table: "Create a Closed table",
  view_no_terminated_table: "Create a Terminated/Cancelled table",
  view_tables_no_segments: "Add segments to your tables",
  view_tasks_no_snapshots: "Add a Tasks Due snapshot",
  view_tasks_no_pending: "Add a Pending Tasks snapshot",
  view_tasks_no_listings: "Add a Listing Tasks snapshot",
  view_tasks_no_critical: "Add a Milestone Tasks snapshot",
  view_triggers_no_snapshots: "Add a Triggers Due snapshot",
  view_triggers_no_errors: "Add a Triggers with Error(s) snapshot",
  view_submissions_no_snapshots: "Add an Intake Submissions snapshot",
  view_dates_no_snapshots: "Add an Upcoming Dates snapshot",
  view_contacts_no_snapshots: "Add an All Contacts snapshot",
  view_contacts_duplicates: "Merge your duplicate contacts",
  view_contacts_no_connections: "Add contact connections",
  view_reports: "Recommendations",
};
// Facts shown side by side on the report.
export const REPORT_PAIRS: [string, string][] = [
  ["current_plan", "recommended_plan"],
  ["team_members", "team_count"],
  ["timezone", "email_address"],
];

// Template sections share their items ("{kind}" is the template type).
const TEMPLATE_KINDS: Record<string, string> = { email: "email", task: "task", doc: "document", text: "text", date: "date", field: "field" };
const TEMPLATE_LABELS: Record<string, string> = {
  not_in_use: "Your {kind} templates",
  no_categories: "Categorize your {kind} templates",
  missing_categories: "Categorize the remaining {kind} templates",
  missing_prefix: "Add a prefix to these {kind} template titles",
  unorganized: "Organize your {kind} templates",
  duplicates: "Delete duplicate {kind} templates",
  needs_cleaning: "Clean up the merge fields in your {kind} templates",
  other: "More {kind} template recommendations",
};
// Each intake form's items (buyer_intake_…, seller_intake_…, listing_intake_…).
const INTAKE_LABELS: Record<string, string> = {
  not_in_use: "Set up your intake form",
  all_fields: "Show and require only the fields you need",
  approval_required: "Require approval fields on the intake form instead",
  documents_on: "Turn off Documents",
  contacts_on: "Turn off Contacts",
  no_conditions: "Add form conditions",
  empty_condition: "Set a dynamic add for every condition",
  fields_in_form_fields: "Remove dynamically added fields from your form fields",
  no_triggers: "Add form triggers",
  triggers_may_not_pass: "Fix the triggers that may not pass",
  trigger_details: "Add details to your triggers",
  no_action_in_details: "Add each trigger's action to its details",
  no_date_template: "Add a date template trigger",
  most_on_approval: "Switch your triggers from Approved to Submitted",
  scattered_executions: "Reorder your trigger executions",
  by_trigger_type: "Group your triggers by condition",
  task_doc_separate: "Combine your task and document template triggers",
  templates_deleted: "Replace deleted templates in your triggers",
  no_conditional_templates: "Break up your task and document templates",
  no_field_triggers: "Add field triggers",
  template_order: "Order your document template triggers in reverse",
  no_internal_instructions: "Add internal instructions",
  holiday_settings_na: "Set your date and skip holiday defaults",
  layout_field_order: "Rearrange your intake form layout to match your contract",
};

// The item's heading in the client's report (null: not in the report).
export function reportLabel(item: ChecklistItem): string | null {
  if (item.key in REPORT_LABELS && REPORT_LABELS[item.key] === null) return null;
  if (item.reportLabel) return item.reportLabel;
  if (item.key in REPORT_LABELS) return REPORT_LABELS[item.key];
  const intake = item.key.match(/^(?:buyer|seller|listing)_intake_(.+)$/);
  if (intake && INTAKE_LABELS[intake[1]]) return INTAKE_LABELS[intake[1]];
  const tpl = item.key.match(/^(email|task|doc|text|date|field)_(.+)$/);
  if (tpl && TEMPLATE_LABELS[tpl[2]]) return TEMPLATE_LABELS[tpl[2]].replace("{kind}", TEMPLATE_KINDS[tpl[1]]);
  if (/^view_/.test(item.key) && item.type === "textarea") return "More recommendations";
  return item.label;
}

// 1234567 -> "1,234,567" (digits only kept).
export const withCommas = (v: string) => {
  const digits = v.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits ? Number(digits).toLocaleString("en-US") : "";
};

const ITEM_KEYS = new Set(
  AUDIT_CHECKLIST.flatMap((s) => s.sections.flatMap((sec) => sec.items.flatMap((i) => [i.key, `${i.key}__detail`]))),
);

export function cleanChecklist(raw: unknown): ChecklistValues {
  const out: ChecklistValues = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ITEM_KEYS.has(k)) continue;
    if (k === "documents_trigger_file_role" && typeof v === "string") out[k] = v === "yes";
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.replace(/\r\n/g, "\n").slice(0, 20000);
    else if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === "string").slice(0, 50).map((x) => x.slice(0, 200));
  }
  return out;
}

// Audit Setups (steps builder): edits to the checklist's names and the
// client's wording, saved as overrides (id -> text). Ids:
//   step:<step key>                 a step's title
//   section:<step key>:<index>      a section's title
//   group:<step key>:<group>        a group heading (all its sections)
//   label:<item key>                an item's name on the form
//   client_label:<item key>         the item's heading in the client's report
//   <field>:<item key>              its client text (report, reportYes, ...)
export const CLIENT_TEXT_FIELDS = ["report", "reportYes", "reportNo", "reportOn", "reportOff", "reportNone"] as const;
export type AuditOverrides = Record<string, string>;

export function applyAuditOverrides(base: ChecklistStep[], o: AuditOverrides): ChecklistStep[] {
  if (Object.keys(o).length === 0) return base;
  return base.map((step) => ({
    ...step,
    title: o[`step:${step.key}`] || step.title,
    sections: step.sections.map((sec, i) => ({
      ...sec,
      title: sec.title ? o[`section:${step.key}:${i}`] || sec.title : sec.title,
      group: sec.group ? o[`group:${step.key}:${sec.group}`] || sec.group : sec.group,
      items: sec.items.map((item) => {
        const next: Record<string, unknown> = { ...item };
        if (o[`label:${item.key}`]) next.label = o[`label:${item.key}`];
        if (o[`client_label:${item.key}`]) next.reportLabel = o[`client_label:${item.key}`];
        for (const f of CLIENT_TEXT_FIELDS) if (f in item && o[`${f}:${item.key}`]) next[f] = o[`${f}:${item.key}`];
        return next as ChecklistItem;
      }),
    })),
  }));
}

// Gives every section its id (see ChecklistSection).
export function withSectionIds(steps: ChecklistStep[]): ChecklistStep[] {
  return steps.map((step) => ({
    ...step,
    sections: step.sections.map((sec, i) => (sec.id ? sec : { ...sec, id: `${step.key}:${i}` })),
  }));
}
