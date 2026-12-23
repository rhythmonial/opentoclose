"use client";

import { setUrlParam } from "@/lib/urlState";

// A <details> whose open state is kept in the address (?param=open), so a
// reload comes back to it open. Closed by default.
export function UrlDetails({
  param,
  open,
  className,
  group,
  children,
}: {
  // For the step builder's expand-all arrow (see ExpandAllButton).
  group?: "pillar" | "item";
  param: string;
  open: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details
      open={open}
      data-group={group}
      className={className} onToggle={(e) => setUrlParam(param, (e.currentTarget as HTMLDetailsElement).open ? "open" : null)}>
      {children}
    </details>
  );
}
