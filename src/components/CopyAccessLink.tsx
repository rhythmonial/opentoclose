"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { copyAccessLink } from "@/app/dashboard/clients/[id]/actions";

// Makes (or reuses) a one-time link and copies it, to paste into an email.
export function CopyAccessLink({
  kind,
  auditId,
  userId,
  label,
  className = "",
}: {
  kind: "owner" | "welcome";
  auditId?: string;
  userId?: string;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"" | "working" | "copied" | string>("");
  return (
    <button
      type="button"
      title={kind === "owner" ? "A link for them to send the account owner's details and login (works once, for 14 days)" : "A link for them to set a password and sign in (works once, for 14 days)"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setState("working");
        const r = await copyAccessLink({ kind, auditId, userId });
        if (!r.url) return setState(r.error ?? "Couldn't copy it.");
        try {
          await navigator.clipboard.writeText(r.url);
          setState("copied");
        } catch {
          window.prompt("Copy this link:", r.url);
          setState("");
        }
        router.refresh();
        setTimeout(() => setState(""), 2500);
      }}
      className={`inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-semibold text-accent hover:border-accent ${className}`}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
        <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      </svg>
      {state === "working" ? "..." : state === "copied" ? "Copied" : state || label}
    </button>
  );
}
