"use client";

import { BrandMark } from "@/components/BrandMark";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// The CRM dropdown: Clients, Contacts and Stripe (the last two are dev-only).
const CRM_LINKS = [
  { href: "/dashboard/clients", label: "Clients", dev: false },
  { href: "/dashboard/contacts", label: "Contacts", dev: true },
  { href: "/dashboard/stripe", label: "Stripe", dev: true },
];

export function StaffNav({ isDev = false }: { isDev?: boolean }) {
  const pathname = usePathname();
  const crmLinks = CRM_LINKS.filter((l) => isDev || !l.dev);
  const crmActive = crmLinks.some((l) => pathname.startsWith(l.href));
  const [crmOpen, setCrmOpen] = useState(false);
  const crmRef = useRef<HTMLDivElement>(null);
  const linkClass = (active: boolean) =>
    `flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs sm:text-sm ${
      active ? "font-semibold text-ink" : "font-medium text-ink-soft"
    }`;

  // Close the menu on a click or Escape outside it (or on picking a page).
  useEffect(() => {
    if (!crmOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!crmRef.current?.contains(e.target as Node)) setCrmOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCrmOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [crmOpen]);
  const [newLeadCount, setNewLeadCount] = useState(0);
  // Clients with a question waiting on our team.
  const [askingCount, setAskingCount] = useState(0);
  // Clients waiting on a set up they requested.
  const [requestingCount, setRequestingCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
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
  }, [pathname]);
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
        <Link href="/dashboard" className={linkClass(pathname === "/dashboard")}>
          Dashboard
        </Link>

        <div ref={crmRef} className="relative shrink-0">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={crmOpen}
            onClick={() => setCrmOpen((o) => !o)}
            className={linkClass(crmActive)}
          >
            CRM
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
            {clientsBubble > 0 && (
              <span
                title={clientsBubbleTitle}
                className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white"
              >
                {clientsBubble}
              </span>
            )}
          </button>
          {crmOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full z-50 mt-2 min-w-[150px] overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
            >
              {crmLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  role="menuitem"
                  onClick={() => setCrmOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2 text-sm hover:bg-bg ${
                    pathname.startsWith(link.href) ? "font-semibold text-ink" : "font-medium text-ink-soft"
                  }`}
                >
                  {link.label}
                  {link.href === "/dashboard/clients" && clientsBubble > 0 && (
                    <span
                      title={clientsBubbleTitle}
                      className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white"
                    >
                      {clientsBubble}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>

        {isDev && (
          <Link href="/dashboard/tasks" className={linkClass(pathname.startsWith("/dashboard/tasks"))}>
            Content
          </Link>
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
