"use client";

import { useState } from "react";
import { setUrlParam } from "@/lib/urlState";

// A <details> whose open state is kept in the address (?param=open), so a
// reload comes back to it open. Closed by default; with defaultOpen, open
// unless the address says ?param=closed.
export function UrlDetails({
  param,
  open,
  className,
  group,
  defaultOpen = false,
  children,
}: {
  defaultOpen?: boolean;
  // For the step builder's expand-all arrow (see ExpandAllButton).
  group?: "pillar" | "item";
  param: string;
  open: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  // Only the first render's value: re-rendering after a save (with the
  // server's possibly older idea of the address) leaves it as it is.
  const [initial] = useState(open);
  return (
    <details
      open={initial}
      data-group={group}
      className={className} onToggle={(e) => {
        const isOpen = (e.currentTarget as HTMLDetailsElement).open;
        setUrlParam(param, defaultOpen ? (isOpen ? null : "closed") : isOpen ? "open" : null);
      }}>
      {children}
    </details>
  );
}
