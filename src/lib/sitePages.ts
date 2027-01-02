// The staff menus. `dev` items are for Josie only (dev_admin staff don't
// see them); a menu with nothing left for someone doesn't show.
export type NavLink = { href: string; label: string; dev?: boolean; also?: string[] };
export type NavGroup = { label: string; links: NavLink[] };
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "CRM",
    links: [
      { href: "/dashboard/socials", label: "Social Media", dev: true },
      { href: "/dashboard/campaigns", label: "Campaigns", dev: true },
      { href: "/dashboard/contacts", label: "Contacts", dev: true },
      { href: "/dashboard/contacts/leads", label: "Leads", dev: true },
    ],
  },
  {
    label: "Clients",
    links: [
      // Each client's own page (under /dashboard/clients) counts as Setups.
      { href: "/dashboard/setups", label: "Setups", also: ["/dashboard/clients", "/dashboard/projects"] },
      { href: "/dashboard/intake", label: "Intake Forms" },
      { href: "/dashboard/onboarding", label: "Onboarding" },
      { href: "/dashboard/communications", label: "Communications" },
      { href: "/dashboard/offboarding", label: "Offboarding", also: ["/dashboard/deliverables", "/dashboard/feedback"] },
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
      { href: "/dashboard/revenue", label: "Revenue", dev: true },
      { href: "/dashboard/expenses", label: "Expenses", dev: true },
      { href: "/dashboard/services", label: "Services", dev: true },
      { href: "/dashboard/payments", label: "Payments", dev: true, also: ["/dashboard/stripe"] },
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
  "/dashboard/offboarding": [
    { href: "/dashboard/offboarding?view=deliverables", label: "Deliverables" },
    { href: "/dashboard/offboarding?view=feedback", label: "Feedback" },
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
  "/dashboard/library": [
    { href: "/dashboard/library?view=published", label: "Published" },
    { href: "/dashboard/library?view=tracker", label: "Production Tracker" },
    { href: "/dashboard/library?view=sources", label: "Sources" },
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
        { href: "/dashboard/documents", label: "Documents" },
        { href: "/dashboard/emails", label: "Emails" },
      ].flatMap(withTabs),
    },
    ...NAV_GROUPS.map((g) => ({ group: g.label, pages: g.links.flatMap(({ href, label }) => withTabs({ href, label })) })),
    { group: "Public site", pages: PUBLIC_PAGES.map((p) => ({ ...p, path: p.label, depth: 0 })) },
  ];
}
