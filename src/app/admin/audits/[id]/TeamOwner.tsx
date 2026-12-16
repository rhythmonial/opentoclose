"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAuditOwner, searchOwnerContacts, setAuditOwner, updateOwnerContact, type OwnerContact, type OwnerInput } from "./ownerActions";

const INPUT = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const LABEL = "font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint";
const ICON_BTN = "flex h-7 w-7 items-center justify-center rounded-md text-ink-soft hover:bg-bg hover:text-accent";

const toInput = (c: OwnerContact | null, fallback?: Partial<OwnerInput>): OwnerInput => ({
  first_name: c?.first_name ?? fallback?.first_name ?? "",
  last_name: c?.last_name ?? fallback?.last_name ?? "",
  email: c?.email ?? fallback?.email ?? "",
  phone: c?.phone ?? fallback?.phone ?? "",
  company: c?.company ?? fallback?.company ?? "",
});

// The team owner on an audit: their contact info (edit it, or take them off),
// or a + to pick one of the contacts or make a new one. It sits inside the
// audit form, so its fields have no names and Enter doesn't submit the form.
export function TeamOwner({
  auditId,
  owner,
  requester,
}: {
  auditId: string;
  owner: OwnerContact | null;
  // The person who requested the audit, to start a new contact from.
  requester: Partial<OwnerInput>;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "pick" | "new">("view");
  const [form, setForm] = useState<OwnerInput>(toInput(owner));
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<OwnerContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (mode !== "pick") return;
    let live = true;
    const t = window.setTimeout(async () => {
      const found = await searchOwnerContacts(query);
      if (live) setResults(found);
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [mode, query]);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return void setError(res.error ?? "Couldn't save.");
      setMode("view");
      router.refresh();
    });
  }

  function open(next: "edit" | "pick" | "new") {
    setError(null);
    if (next === "edit") setForm(toInput(owner));
    if (next === "new") setForm(toInput(null, requester));
    if (next === "pick") setQuery("");
    setMode(next);
  }

  const set = (k: keyof OwnerInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const fieldsForm = (onSave: () => void, label: string) => (
    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className={LABEL}>First name</span>
        <input value={form.first_name} onChange={set("first_name")} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Last name</span>
        <input value={form.last_name} onChange={set("last_name")} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Email</span>
        <input type="email" value={form.email} onChange={set("email")} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>Phone</span>
        <input value={form.phone} onChange={set("phone")} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={LABEL}>Company</span>
        <input value={form.company} onChange={set("company")} className={INPUT} />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="button" disabled={pending} onClick={onSave} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : label}
        </button>
        <button type="button" onClick={() => setMode("view")} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft">
          Cancel
        </button>
      </div>
    </div>
  );

  const name = owner ? [owner.first_name, owner.last_name].filter(Boolean).join(" ") : "";

  return (
    <div
      // Edits here aren't the audit's own fields, so they don't start its autosave.
      onChange={(e) => e.stopPropagation()}
      onInput={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className={LABEL}>Team owner</h2>
        {mode === "view" && owner && (
          <div className="flex gap-1">
            <button type="button" aria-label="Edit team owner" title="Edit" onClick={() => open("edit")} className={ICON_BTN}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Remove team owner"
              title="Remove from this audit"
              disabled={pending}
              onClick={() => run(() => setAuditOwner(auditId, null))}
              className={ICON_BTN}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        {mode === "view" && !owner && (
          <button type="button" aria-label="Add team owner" title="Add team owner" onClick={() => open("pick")} className={ICON_BTN}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
      </div>

      {mode === "view" && owner && (
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-ink">
          <span className="font-semibold">{name || owner.email}</span>
          <a href={`mailto:${owner.email}`} className="text-ink-soft hover:text-accent">
            {owner.email}
          </a>
          {owner.phone && <span className="text-ink-soft">{owner.phone}</span>}
          {owner.company && <span className="text-ink-faint">{owner.company}</span>}
        </div>
      )}
      {mode === "view" && !owner && <p className="mt-1 text-ink-faint">No team owner yet. Click + to pick one of your contacts or add a new one.</p>}

      {mode === "edit" && fieldsForm(() => owner && run(() => updateOwnerContact(owner.id, form)), "Save")}

      {mode === "pick" && (
        <div className="mt-2 rounded-lg border border-border-soft p-3">
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your contacts by name, email or company" className={INPUT} />
          <ul className="mt-2 flex flex-col">
            {results.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => setAuditOwner(auditId, c.id))}
                  className="flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-bg"
                >
                  <span className="font-semibold text-ink">{[c.first_name, c.last_name].filter(Boolean).join(" ") || c.email}</span>
                  <span className="text-xs text-ink-soft">
                    {c.email}
                    {c.company ? ` · ${c.company}` : ""}
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-2 py-1.5 text-xs text-ink-faint">No contacts match.</li>}
          </ul>
          <div className="mt-2 flex gap-2 border-t border-border-soft pt-2">
            <button type="button" onClick={() => open("new")} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white">
              Create new contact
            </button>
            <button type="button" onClick={() => setMode("view")} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft">
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === "new" && fieldsForm(() => run(() => createAuditOwner(auditId, form)), "Add as team owner")}
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
