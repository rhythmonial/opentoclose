"use client";

import { BrandMark } from "@/components/BrandMark";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// The staff menus. `dev` items are for Josie only (dev_admin staff don't
// see them); a menu with nothing left for someone doesn't show.
type NavLink = { href: string; label: string; dev?: boolean; also?: string[] };
type NavGroup = { label: string; links: NavLink[] };
const GROUPS: NavGroup[] = [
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

export function StaffNav({ isDev = false }: { isDev?: boolean }) {
  const pathname = usePathname();
  const [newLeadCount, setNewLeadCount] = useState(0);
  // Clients with a question waiting on our team.
  const [askingCount, setAskingCount] = useState(0);
  // Clients waiting on a set up they requested.
  const [requestingCount, setRequestingCount] = useState(0);
  // Ideas found on a watched source since Library > Sources was opened.
  const [newIdeaCount, setNewIdeaCount] = useState(0);
  // My tasks that are overdue.
  const [overdueCount, setOverdueCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const clear = () => setNewIdeaCount(0);
    window.addEventListener("ideas-seen", clear);
    return () => window.removeEventListener("ideas-seen", clear);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    if (isDev) {
      supabase
        .from("idea_source_entries")
        .select("entry_key", { count: "exact", head: true })
        .eq("is_new", true)
        .is("dismissed_at", null)
        .then(({ count }) => {
          if (!cancelled) setNewIdeaCount(count ?? 0);
        });
    }
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      supabase
        .from("staff_tasks")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", data.user.id)
        .is("done_at", null)
        .lt("due_date", new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }))
        .then(({ count }) => {
          if (!cancelled) setOverdueCount(count ?? 0);
        });
    });
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("status", "new")
      .neq("source", "signup")
      .is("archived_at", null)
      .then(({ count }) => {
        if (!cancelled) setNewLeadCount(count ?? 0);
      });
    supabase
      .from("support_tickets")
      .select("client_id")
      .eq("status", "open")
      .then(async ({ data }) => {
        const ids = [...new Set((data ?? []).map((t) => t.client_id))];
        if (ids.length === 0) {
          if (!cancelled) setAskingCount(0);
          return;
        }
        const { data: people } = await supabase
          .from("profiles")
          .select("client_account_id")
          .in("id", ids);
        const accounts = new Set((people ?? []).map((p) => p.client_account_id).filter(Boolean));
        if (!cancelled) setAskingCount(accounts.size);
      });
    supabase
      .from("setup_requests")
      .select("client_account_id")
      .is("done_at", null)
      .then(({ data }) => {
        if (!cancelled) {
          setRequestingCount(new Set((data ?? []).map((r) => r.client_account_id)).size);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, isDev]);

  // Close the phone menu on moving to another page.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  const clientsWaiting = askingCount + requestingCount;
  const badges: Record<string, { n: number; title: string }> = {
    "/dashboard/contacts/leads": { n: isDev ? newLeadCount : 0, title: `${newLeadCount} new lead${newLeadCount === 1 ? "" : "s"}` },
    "/dashboard/clients": {
      n: clientsWaiting,
      title: [
        askingCount > 0 && `${askingCount} client${askingCount === 1 ? "" : "s"} with a question`,
        requestingCount > 0 && `${requestingCount} client${requestingCount === 1 ? "" : "s"} waiting on a set up`,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    "/dashboard/library": { n: newIdeaCount, title: `${newIdeaCount} new idea${newIdeaCount === 1 ? "" : "s"} in Library > Sources` },
  };
  const groups = GROUPS.map((g) => ({
    label: g.label,
    items: g.links
      .filter((l) => isDev || !l.dev)
      .map((l) => ({ ...l, badge: badges[l.href]?.n ?? 0, badgeTitle: badges[l.href]?.title })),
  })).filter((g) => g.items.length > 0);
  const groupBadge = (items: { badge: number; badgeTitle?: string }[]) => ({
    n: items.reduce((s, i) => s + i.badge, 0),
    title: items.filter((i) => i.badge > 0).map((i) => i.badgeTitle).join(" · "),
  });
  const topLink = (href: string, label: string, badge = 0, badgeTitle?: string) => (
    <Link
      href={href}
      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm ${
        pathname === href ? "font-semibold text-ink" : "font-medium text-ink-soft hover:text-ink"
      }`}
    >
      {label}
      <Bubble n={badge} title={badgeTitle} />
    </Link>
  );

  return (
    <div className="relative flex h-[64px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-4 sm:h-[76px] sm:px-6 lg:px-12">
      <Link href="/dashboard" className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
        <BrandMark className="h-[30px] w-[30px] shrink-0 sm:h-[34px] sm:w-[34px]" />
        <span className="hidden truncate font-display text-[17px] font-bold text-ink sm:inline lg:hidden xl:inline">
          OTC Setup with Josie
        </span>
      </Link>

      {/* Wide screens: the menus in a row. */}
      <nav className="hidden min-w-0 items-center gap-5 lg:flex xl:gap-6">
        {topLink("/dashboard", "Dashboard")}
        {topLink("/dashboard/tasks", "Tasks", overdueCount, `${overdueCount} overdue task${overdueCount === 1 ? "" : "s"}`)}
        {groups.map((g) => {
          const b = groupBadge(g.items);
          return <NavMenu key={g.label} label={g.label} pathname={pathname} items={g.items} badge={b.n} badgeTitle={b.title} />;
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-3">
        {/* Phones and tablets: one menu with everything. */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-expanded={mobileOpen}
          aria-label="Menu"
          className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft sm:h-9 sm:w-9 lg:hidden"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          {overdueCount + groups.reduce((s, g) => s + groupBadge(g.items).n, 0) > 0 && (
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-danger" aria-hidden />
          )}
        </button>
        <Link
          href="/profile"
          aria-label="Profile"
          title="Profile"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft sm:h-9 sm:w-9"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </Link>
      </div>

      {mobileOpen && (
        <div className="absolute inset-x-0 top-full z-50 max-h-[calc(100vh-64px)] overflow-y-auto border-b border-border bg-surface px-4 py-3 shadow-lg sm:px-6 lg:hidden">
          <div className="flex flex-col gap-1">
            {topLink("/dashboard", "Dashboard")}
            <div className="py-1">{topLink("/dashboard/tasks", "Tasks", overdueCount)}</div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g.label}>
                <div className="font-caption text-[11px] font-bold uppercase tracking-wide text-ink-faint">{g.label}</div>
                <ul className="mt-1 flex flex-col">
                  {g.items.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className={`flex items-center gap-1.5 py-1 text-sm ${
                          l.href === currentHref(pathname, g.items) ? "font-semibold text-ink" : "font-medium text-ink-soft"
                        }`}
                      >
                        {l.label}
                        <Bubble n={l.badge} title={l.badgeTitle} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Bubble({ n, title }: { n: number; title?: string }) {
  return n > 0 ? (
    <span
      title={title}
      className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white"
    >
      {n}
    </span>
  ) : null;
}

// A header item that opens a small menu of pages. Active when the current
// page is one of them; `badge` is a red count shown beside the label (and
// each item can carry its own).
function NavMenu({
  label,
  items,
  pathname,
  badge = 0,
  badgeTitle,
}: {
  label: string;
  items: { href: string; label: string; badge: number; badgeTitle?: string; also?: string[] }[];
  pathname: string;
  badge?: number;
  badgeTitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Opens on hover (a short delay before closing, so the pointer can move
  // down into the menu); a click still toggles it on touch screens.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hoverClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);
  const isHere = (l: { href: string }) => l.href === currentHref(pathname, items);
  const active = items.some(isHere);

  // Close on a click or Escape outside it (or on picking a page).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const bubble = (n: number, title?: string) =>
    n > 0 && (
      <span
        title={title}
        className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white"
      >
        {n}
      </span>
    );

  return (
    <div
      ref={ref}
      className="relative shrink-0"
      onPointerEnter={(e) => e.pointerType === "mouse" && hoverOpen()}
      onPointerLeave={(e) => e.pointerType === "mouse" && hoverClose()}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs sm:text-sm ${
          active ? "font-semibold text-ink" : "font-medium text-ink-soft"
        }`}
      >
        {label}
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
        {bubble(badge, badgeTitle)}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 min-w-[150px] pt-2"
        >
          <div className="overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg">
          {items.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`flex items-center justify-between gap-3 px-3.5 py-2 text-sm hover:bg-bg ${
                isHere(link) ? "font-semibold text-ink" : "font-medium text-ink-soft"
              }`}
            >
              {link.label}
              {bubble(link.badge, link.badgeTitle)}
            </Link>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Which of these links is the current page: the longest one the address
// starts with (so Leads, not Contacts, on /dashboard/contacts/leads).
export function currentHref(pathname: string, items: { href: string }[]) {
  return items
    .filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}
