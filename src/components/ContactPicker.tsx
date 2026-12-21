"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useClickAway } from "@/components/useClickAway";

export type ContactOption = { id: string; name: string; email: string };

// Pick any number of people from Contacts (a dropdown with a search). Each
// picked one is submitted as `name`; `form` ties the inputs to a form they
// sit outside of. A hidden "contacts_field" marks that the field was shown.
export function ContactPicker({
  name,
  contacts,
  selected,
  form,
  label = "Contacts (only they see it)",
}: {
  name: string;
  contacts: ContactOption[];
  selected: string[];
  form?: string;
  label?: string;
}) {
  const [picked, setPicked] = useState(() => new Set(selected));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useClickAway(ref, open, close);

  const byId = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? contacts.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(t)) : contacts;
    return list.slice(0, 100);
  }, [contacts, q]);
  const chosen = [...picked].map((id) => byId.get(id)).filter((c): c is ContactOption => Boolean(c));

  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div ref={ref} className="relative flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-ink-soft">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-[38px] w-full flex-wrap items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-left text-sm text-ink outline-none focus:border-accent"
      >
        {chosen.length === 0 ? (
          <span className="px-0.5 text-ink-faint">Pick contacts</span>
        ) : (
          chosen.map((c) => (
            <span key={c.id} className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
              {c.name || c.email}
            </span>
          ))
        )}
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
          <div className="border-b border-border p-2">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email"
              className="w-full rounded-lg border border-border bg-bg px-3 py-1.5 text-sm text-ink outline-none focus:border-accent"
            />
          </div>
          <ul className="max-h-64 overflow-y-auto">
            {matches.length === 0 && <li className="px-3 py-2.5 text-xs text-ink-faint">No one matches.</li>}
            {matches.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm font-normal text-ink hover:bg-bg">
                  <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 truncate">
                    {c.name || c.email}
                    {c.name && <span className="ml-1.5 text-xs text-ink-faint">{c.email}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <input type="hidden" name="contacts_field" value="1" form={form} />
      {[...picked].map((id) => (
        <input key={id} type="hidden" name={name} value={id} form={form} />
      ))}
    </div>
  );
}
