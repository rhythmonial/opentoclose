"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { autosaveAuditRequest, updateAuditRequest } from "../actions";

// The audit page's form: saves a moment after each change (no page change),
// and Save & Close saves and goes back to the Clients page.
export function AutoSaveForm({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef(false);
  const again = useRef(false);
  const [state, setState] = useState<"idle" | "changed" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!ref.current) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setState("saving");
    const res = await autosaveAuditRequest(new FormData(ref.current));
    running.current = false;
    if (again.current) {
      again.current = false;
      return void run();
    }
    setState(res.ok ? "saved" : "error");
    setError(res.ok ? null : (res.error ?? "Couldn't save."));
    // Updates what's worked out on the server (pay link, emails).
    if (res.ok) router.refresh();
  }

  function changed() {
    setState("changed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void run(), 1200);
  }

  // Unsaved changes when leaving: save them first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (state === "changed" || state === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  return (
    <form ref={ref} action={updateAuditRequest} onInput={changed} onChange={changed}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-40">
        {state !== "idle" && (
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-semibold shadow ${
              state === "error" ? "bg-danger text-white" : state === "saved" ? "bg-success-soft text-success" : "bg-surface text-ink-soft"
            }`}
          >
            {state === "saving" || state === "changed" ? "Saving…" : state === "saved" ? "All changes saved" : error}
          </span>
        )}
      </div>
    </form>
  );
}
