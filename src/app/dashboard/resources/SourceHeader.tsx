"use client";

import { useState } from "react";
import { setUrlParam } from "@/lib/urlState";

// The top of an open source: its details, an Edit (pencil) icon and Check
// now. The pencil opens the edit form right below; that it's open is kept
// in the address (?<param>=open).
export function SourceHeader({
  param,
  initialOpen,
  info,
  checkNow,
  edit,
}: {
  param: string;
  initialOpen: boolean;
  info: React.ReactNode;
  checkNow: React.ReactNode;
  edit: React.ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const toggle = () => {
    setOpen(!open);
    setUrlParam(param, open ? null : "open");
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border px-4 py-3">
        <div className="min-w-0">{info}</div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            title={open ? "Close edit" : "Edit source"}
            // Same height and color as the Check now button beside it.
            className={`flex h-[26px] w-[26px] items-center justify-center rounded-lg border ${
              open ? "border-accent text-accent" : "border-border text-ink-soft hover:border-accent hover:text-accent"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span className="sr-only">Edit source</span>
          </button>
          {checkNow}
        </div>
      </div>
      {open && <div className="flex flex-col gap-3 border-t border-border-soft bg-bg px-4 py-4">{edit}</div>}
    </>
  );
}
