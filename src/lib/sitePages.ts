// The staff menus. `dev` items are for Josie only (dev_admin staff don't
// see them); a menu with nothing left for someone doesn't show.
export type NavLink = { href: string; label: string; dev?: boolean; also?: string[] };
export type NavGroup = { label: string; links: NavLink[] };
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Projects",
    links: [
      { href: "/dashboard/projects", label: "Setups" },
      { href: "/dashboard/documents", label: "Documents", dev: true },
    ],
  },
  {
    label: "CRM",
    links: [
      { href: "/dashboard/contacts", label: "Contacts", dev: true },
      { href: "/dashboard/contacts/leads", label: "Leads", dev: true },
      { href: "/dashboard/clients", label: "Clients" },
    ],
  },
  {
    label: "Clients",
    links: [
      { href: "/dashboard/onboarding", label: "Onboarding" },
      { href: "/dashboard/intake", label: "Intake Forms" },
      { href: "/dashboard/communications", label: "Communications" },
      { href: "/dashboard/deliverables", label: "Deliverables" },
      { href: "/dashboard/feedback", label: "Feedback" },
      { href: "/dashboard/offboarding", label: "Offboarding" },
    ],
  },
  {
    label: "Market",
    links: [
      { href: "/dashboard/campaigns", label: "Campaigns", dev: true },
      { href: "/dashboard/socials", label: "Social Media", dev: true },
    ],
  },
  {
    label: "Content",
    links: [
      { href: "/dashboard/production", label: "Production", dev: true },
      { href: "/dashboard/library", label: "Library", dev: true },
    ],
  },
  {
    label: "Finance",
    links: [
      { href: "/dashboard/stripe", label: "Stripe", dev: true },
      { href: "/dashboard/payments", label: "Payments", dev: true },
      { href: "/dashboard/revenue", label: "Revenue", dev: true },
    ],
  },
];

// Every page a task can link to: the menus, the tabs inside them, and the
// public site. Grouped for the task's page dropdown.
export const SITE_PAGES: { group: string; pages: { href: string; label: string }[] }[] = [
  {
    group: "Main",
    pages: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/dashboard/tasks", label: "My Tasks" },
      { href: "/dashboard/tasks?view=templates", label: "Task templates" },
    ],
  },
  ...NAV_GROUPS.map((g) => ({ group: g.label, pages: g.links.map(({ href, label }) => ({ href, label })) })),
  {
    group: "Tabs",
    pages: [
      { href: "/dashboard/socials?tab=calendar", label: "Social Media: Social Calendar" },
      { href: "/dashboard/socials?tab=group", label: "Social Media: Facebook Group" },
      { href: "/dashboard/socials?tab=events", label: "Social Media: Events" },
      { href: "/dashboard/library?view=tracker", label: "Library: Production Tracker" },
      { href: "/dashboard/library?view=sources", label: "Library: Sources" },
      { href: "/dashboard/intake?view=existing", label: "Intake Forms: Existing" },
      { href: "/dashboard/production?view=existing", label: "Production: Existing Setups" },
    ],
  },
  {
    group: "Public site",
    pages: [
      { href: "/", label: "Home" },
      { href: "/about", label: "About" },
      { href: "/pricing", label: "Pricing" },
      { href: "/audit", label: "$55 OTC Audit" },
      { href: "/founding", label: "Founding Group application" },
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
    ],
  },
];

export const pageLabel = (href: string) => {
  for (const g of SITE_PAGES) for (const p of g.pages) if (p.href === href) return p.label;
  return href;
};
