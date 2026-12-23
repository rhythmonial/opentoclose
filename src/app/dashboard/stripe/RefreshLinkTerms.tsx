"use client";

import { useState } from "react";
import { refreshLinkTerms } from "./actions";

// Puts the no-refund terms on every active payment link (same URLs).
export function RefreshLinkTerms() {
  const [state, setState] = useState("");
  return (
    <span className="flex items-center gap-2 text-xs">
      <button
        type="button"
        disabled={state === "..."}
        onClick={async () => {
          setState("...");
          const r = await refreshLinkTerms();
          setState([r.message, r.error].filter(Boolean).join(" "));
        }}
        className="rounded-md border border-border px-2.5 py-1 font-semibold text-accent hover:border-accent disabled:opacity-60"
      >
        {state === "..." ? "Updating..." : "Add the terms to all links"}
      </button>
      {state && state !== "..." && <span className="text-ink-soft">{state}</span>}
    </span>
  );
}
