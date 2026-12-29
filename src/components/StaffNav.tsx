"use client";

import { BrandMark } from "@/components/BrandMark";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Projects: every setup (New and Existing) and the document library.
const PROJECT_LINKS = [
  { href: "/dashboard/projects", label: "Setups", dev: false },
  { href: "/dashboard/documents", label: "Documents", dev: true },
];

// Content: social media, the Step Builder (the lessons each setup works
// through) and the Resource Center.
const CONTENT_LINKS = [
  { href: "/dashboard/socials", label: "Socials" },
  { href: "/dashboard/production", label: "Step Builder" },
  { href: "/dashboard/resources", label: "Resources" },
];

// The CRM dropdown: Contacts (its tabs include Clients), Campaigns and
// Stripe. Staff who can't see Contacts get a plain Clients link instead.

const CRM_LINKS = [
  { href: "/dashboard/clients", label: "Clients", dev: false, devHidden: true },
  { href: "/dashboard/contacts", label: "Contacts", dev: true, devHidden: false },
  { href: "/dashboard/campaigns", label: "Campaigns", dev: true, devHidden: false },
  { href: "/dashboard/stripe", label: "Stripe", dev: true, devHidden: false },
];

export function StaffNav({ isDev = false }: { isDev?: boolean }) {
  const pathname = usePathname();
  const crmLinks = CRM_LINKS.filter((l) => (isDev ? !l.devHidden : !l.dev));
  const [newLeadCount, setNewLeadCount] = useState(0);
  // Clients with a question waiting on our team.
  const [askingCount, setAskingCount] = useState(0);
  // Clients waiting on a set up they requested.
  const [requestingCount, setRequestingCount] = useState(0);
  // Ideas found on a watched source since Resources > Sources was opened.
  const [newIdeaCount, setNewIdeaCount] = useState(0);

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
  const clientsBubble = newLeadCount + askingCount + requestingCount;
  const clientsBubbleTitle = [
    newLeadCount > 0 && `${newLeadCount} new lead${newLeadCount === 1 ? "" : "s"}`,
    askingCount > 0 &&
      `${askingCount} client${askingCount === 1 ? "" : "s"} with a question`,
    requestingCount > 0 &&
      `${requestingCount} client${requestingCount === 1 ? "" : "s"} waiting on a set up`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex h-[64px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-4 sm:h-[76px] sm:px-6 lg:px-12">
      <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
        <BrandMark className="h-[30px] w-[30px] shrink-0 sm:h-[34px] sm:w-[34px]" />
        <span className="hidden truncate font-display text-[17px] font-bold text-ink sm:inline">
          OTC Setup with Josie
        </span>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-4 px-1 sm:flex-none sm:justify-center sm:gap-6 sm:px-0">
        <Link
          href="/dashboard"
          className={`flex shrink-0 items-center whitespace-nowrap text-xs sm:text-sm ${
            pathname === "/dashboard" ? "font-semibold text-ink" : "font-medium text-ink-soft"
          }`}
        >
          Dashboard
        </Link>

        <NavMenu
          label="Projects"
          pathname={pathname}
          items={PROJECT_LINKS.filter((l) => isDev || !l.dev).map((l) => ({ ...l, badge: 0 }))}
        />

        <NavMenu
          label="CRM"
          pathname={pathname}
          items={crmLinks.map((l) => ({
            ...l,
            badge: l.href === "/dashboard/clients" || (isDev && l.href === "/dashboard/contacts") ? clientsBubble : 0,
            also: l.href === "/dashboard/contacts" ? ["/dashboard/clients"] : [],
          }))}
          badge={clientsBubble}
          badgeTitle={clientsBubbleTitle}
        />

        {isDev && (
          <NavMenu
            label="Content"
            pathname={pathname}
            items={CONTENT_LINKS.map((l) => ({ ...l, badge: l.href === "/dashboard/resources" ? newIdeaCount : 0 }))}
            badge={newIdeaCount}
            badgeTitle={`${newIdeaCount} new idea${newIdeaCount === 1 ? "" : "s"} in Resources > Sources`}
          />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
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
    </div>
  );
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
  items: { href: string; label: string; badge: number; also?: string[] }[];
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
  const isHere = (l: { href: string; also?: string[] }) =>
    [l.href, ...(l.also ?? [])].some((h) => pathname.startsWith(h));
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
              {bubble(link.badge, badgeTitle)}
            </Link>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
