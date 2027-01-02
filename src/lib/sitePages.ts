// The staff menus. `dev` items are for Josie only (dev_admin staff don't
// see them); a menu with nothing left for someone doesn't show.
export type NavLink = { href: string; label: string; dev?: boolean; also?: string[] };
export type NavGroup = { label: string; links: NavLink[] };
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Pipeline",
    links: [
      { href: "/dashboard/socials", label: "Social Media", dev: true },
      { href: "/dashboard/campaigns", label: "Campaigns", dev: true },
      { href: "/dashboard/contacts", label: "Contacts", dev: true },
      { href: "/dashboard/contacts/leads", label: "Leads", dev: true },
      // Each client's own page (under /dashboard/clients) counts as Setups,
      // and so do the old addresses that lead there.
      {
        href: "/dashboard/setups",
        label: "Setups",
        also: ["/dashboard/clients", "/dashboard/projects", "/dashboard/onboarding", "/dashboard/offboarding", "/dashboard/deliverables", "/dashboard/feedback"],
      },
    ],
  },
  {
    label: "Content",
    links: [
      { href: "/dashboard/library", label: "Library", dev: true },
      { href: "/dashboard/content", label: "Production", dev: true },
      { href: "/dashboard/production", label: "Setup Steps", dev: true },
    ],
  },
  {
    label: "Finance",
    links: [
      { href: "/dashboard/tracking", label: "Tracking", dev: true, also: ["/dashboard/revenue", "/dashboard/expenses"] },
      { href: "/dashboard/payments", label: "Payments", dev: true, also: ["/dashboard/stripe"] },
      { href: "/dashboard/services", label: "Services", dev: true },
    ],
  },
];

// The tabs inside pages, listed under their page in a task's page dropdown.
const TABS: Record<string, { href: string; label: string }[]> = {
  "/dashboard/tasks": [
    { href: "/dashboard/tasks?view=due", label: "Due" },
    { href: "/dashboard/tasks?view=completed", label: "Completed" },
    { href: "/dashboard/tasks?view=templates", label: "Templates" },
  ],
  "/dashboard/emails": [
    { href: "/dashboard/emails?view=drafting", label: "Drafting" },
    { href: "/dashboard/emails?view=canned", label: "Canned responses" },
  ],
  "/dashboard/documents": [
    { href: "/dashboard/documents?view=contracts", label: "Contracts" },
    { href: "/dashboard/documents?view=company", label: "Company" },
  ],
  "/dashboard/setups": [
    { href: "/dashboard/setups?view=projects", label: "Projects" },
    { href: "/dashboard/setups?view=deliverables", label: "Deliverables" },
    { href: "/dashboard/setups?view=feedback", label: "Feedback" },
  ],
  "/dashboard/intake": [
    { href: "/dashboard/intake?view=existing", label: "Existing" },
    { href: "/dashboard/intake?view=submitted", label: "Submitted" },
  ],
  "/dashboard/campaigns": [
    { href: "/dashboard/campaigns?view=management", label: "Management" },
    { href: "/dashboard/campaigns?view=tracking", label: "Tracking" },
  ],
  "/dashboard/socials": [
    { href: "/dashboard/socials?tab=calendar", label: "Social Calendar" },
    { href: "/dashboard/socials?tab=group", label: "Facebook Group" },
    { href: "/dashboard/socials?tab=events", label: "Events" },
  ],
  "/dashboard/production": [
    { href: "/dashboard/production?view=new", label: "New Setups" },
    { href: "/dashboard/production?view=existing", label: "Existing Setups" },
  ],
  "/dashboard/content": [
    { href: "/dashboard/content?view=published", label: "Published" },
    { href: "/dashboard/content?view=tracker", label: "Creation" },
    { href: "/dashboard/content?view=sources", label: "Sources" },
  ],
  "/dashboard/library": [
    { href: "/dashboard/library?tab=training", label: "Training" },
    { href: "/dashboard/library?tab=replay", label: "Replays" },
    { href: "/dashboard/library?tab=faq", label: "FAQs" },
    { href: "/dashboard/library?tab=custom", label: "Custom" },
  ],
  "/dashboard/tracking": [
    { href: "/dashboard/tracking?view=overview", label: "Overview" },
    { href: "/dashboard/tracking?view=revenue", label: "Revenue" },
    { href: "/dashboard/tracking?view=expenses", label: "Expenses" },
  ],
};

const PUBLIC_PAGES = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/pricing", label: "Pricing" },
  { href: "/audit", label: "$55 OTC Audit" },
  { href: "/founding", label: "Founding Group application" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

export type PageOption = { href: string; label: string; path: string; depth: number };

// Every page a task can link to, grouped by menu, each page's tabs under it
// and `under` (keyed by a tab's address) under that tab.
export function sitePages(under: Record<string, { href: string; label: string }[]> = {}) {
  const withTabs = (page: { href: string; label: string }): PageOption[] => [
    { ...page, path: page.label, depth: 0 },
    ...(TABS[page.href] ?? []).flatMap((t) => [
      { ...t, path: `${page.label}: ${t.label}`, depth: 1 },
      ...(under[t.href] ?? []).map((u) => ({ ...u, path: `${page.label}: ${u.label}`, depth: 2 })),
    ]),
  ];
  return [
    {
      group: "HQ",
      pages: [
        { href: "/dashboard", label: "Dashboard" },
        { href: "/dashboard/tasks", label: "My Tasks" },
        { href: "/dashboard/emails", label: "Emails" },
        { href: "/dashboard/documents", label: "Files" },
        { href: "/dashboard/intake", label: "Forms" },
      ].flatMap(withTabs),
    },
    ...NAV_GROUPS.map((g) => ({ group: g.label, pages: g.links.flatMap(({ href, label }) => withTabs({ href, label })) })),
    { group: "Public site", pages: PUBLIC_PAGES.map((p) => ({ ...p, path: p.label, depth: 0 })) },
  ];
}
