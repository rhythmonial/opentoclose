"use client";

import { useState, type ReactNode } from "react";
import { setUrlParam } from "@/lib/urlState";

// A <details> whose open state is kept in the address as ?param=value (one
// open at a time per param), so a reload comes back to it open.
export function ValueDetails({
  param,
  value,
  defaultOpen,
  className,
  id,
  summary,
  summaryClassName,
  children,
}: {
  param: string;
  value: string;
  defaultOpen: boolean;
  className?: string;
  id?: string;
  summary: ReactNode;
  summaryClassName?: string;
  children: ReactNode;
}) {
  // Only the first render's value, so a save's refresh doesn't close it.
  const [initial] = useState(defaultOpen);
  return (
    <details
      id={id}
      open={initial}
      className={className}
      onToggle={(e) => {
        const open = (e.currentTarget as HTMLDetailsElement).open;
        const current = new URLSearchParams(window.location.search).get(param);
        if (open) setUrlParam(param, value);
        else if (current === value) setUrlParam(param, null);
      }}
    >
      <summary className={summaryClassName}>{summary}</summary>
      {children}
    </details>
  );
}
