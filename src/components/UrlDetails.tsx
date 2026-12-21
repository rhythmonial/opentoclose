"use client";

import { setUrlParam } from "@/lib/urlState";

// A <details> whose open state is kept in the address (?param=open), so a
// reload comes back to it open. Closed by default.
export function UrlDetails({
  param,
  open,
  className,
  children,
}: {
  param: string;
  open: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details
      open={open}
      className={className} onToggle={(e) => setUrlParam(param, (e.currentTarget as HTMLDetailsElement).open ? "open" : null)}>
      {children}
    </details>
  );
}
