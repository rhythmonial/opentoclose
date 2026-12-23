"use client";

import { useState } from "react";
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
  // Only the first render's value: re-rendering after a save (with the
  // server's possibly older idea of the address) leaves it as it is.
  const [initial] = useState(open);
  return (
    <details
      open={initial}
      data-group={group}
      className={className} onToggle={(e) => setUrlParam(param, (e.currentTarget as HTMLDetailsElement).open ? "open" : null)}>
      {children}
    </details>
  );
}
