"use client";

import { useEffect, useRef, useState } from "react";

// Save for a form it sits outside of (the item's form ends before Posted).
// Shows "Saving..." from the click until the page comes back with a newer
// save time, then "Saved" for a moment.
export function SaveButton({ formId, savedAt, className }: { formId: string; savedAt: string; className?: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const first = useRef(savedAt);

  useEffect(() => {
    const form = document.getElementById(formId);
    if (!form) return;
    const onSubmit = () => setState("saving");
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [formId, savedAt]);

  useEffect(() => {
    if (savedAt === first.current) return;
    first.current = savedAt;
    setState("saved");
    const t = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(t);
  }, [savedAt]);

  // If nothing comes back (no change to save), don't stay on "Saving...".
  useEffect(() => {
    if (state !== "saving") return;
    const t = window.setTimeout(() => setState("idle"), 8000);
    return () => window.clearTimeout(t);
  }, [state]);

  return (
    <button type="submit" form={formId} disabled={state === "saving"} className={`${className ?? ""} disabled:opacity-60`}>
      {state === "saving" ? "Saving..." : state === "saved" ? "Saved \u2713" : "Save"}
    </button>
  );
}
