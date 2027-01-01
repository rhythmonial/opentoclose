"use client";

import { useState, type ReactNode } from "react";
import { setUrlParam } from "@/lib/urlState";

// An event, collapsed to its title line until clicked. The open one is kept
// in the address (?event=) so a reload comes back to it.
export function EventCard({
  id,
  defaultOpen,
  title,
  actions,
  children,
}: {
  id: string;
  defaultOpen: boolean;
  title: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={`event-${id}`} className="scroll-mt-4 rounded-xl border border-border bg-surface">
      <div className="flex items-start gap-3 p-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            setUrlParam("event", open ? null : id);
          }}
          className="flex min-w-0 flex-1 items-start gap-2 text-left"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`mt-1.5 shrink-0 text-ink-soft transition-transform ${open ? "rotate-90" : ""}`}
            aria-hidden
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
          <div className="min-w-0">{title}</div>
        </button>
        <div className="shrink-0">{actions}</div>
      </div>
      {open && <div className="border-t border-border px-5 pb-5">{children}</div>}
    </section>
  );
}

// A trash-can delete button that asks first.
export function TrashButton({ message, label }: { message: string; label: string }) {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
      className="rounded-md p-1.5 text-ink-faint hover:bg-danger/10 hover:text-danger"
      aria-label={label}
      title={label}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h18" />
        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
      </svg>
    </button>
  );
}
