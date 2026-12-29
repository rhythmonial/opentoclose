"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { DirectoryAccount, Person } from "@/lib/clientDirectory";

// Pick a client by searching a person's name or the business name. Picking
// one fills in the business and (with people) everyone on its team, each with
// an x to take them off. Sends client_account_id and people (JSON) with the
// form.
export function ClientPicker({
  accounts,
  people: withPeople = true,
  defaultAccountId = null,
  defaultPeople,
  required = false,
  placeholder = "Search a client or business",
}: {
  accounts: DirectoryAccount[];
  people?: boolean;
  defaultAccountId?: string | null;
  defaultPeople?: Person[];
  required?: boolean;
  placeholder?: string;
}) {
  const [accountId, setAccountId] = useState<string | null>(defaultAccountId);
  const [picked, setPicked] = useState<Person[]>(
    defaultPeople ?? accounts.find((a) => a.id === defaultAccountId)?.people ?? [],
  );
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const account = accounts.find((a) => a.id === accountId) ?? null;

  type Hit = { key: string; account: DirectoryAccount; person: Person | null };
  const hits = useMemo<Hit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: Hit[] = [];
    for (const a of accounts) {
      const bizMatch = !q || a.name.toLowerCase().includes(q);
      if (bizMatch) out.push({ key: a.id, account: a, person: null });
      if (!q) continue;
      for (const p of a.people) {
        if (p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)) {
          out.push({ key: `${a.id}:${p.id}`, account: a, person: p });
        }
      }
    }
    return out.slice(0, 30);
  }, [accounts, query]);

  const choose = (h: Hit) => {
    setAccountId(h.account.id);
    setPicked(h.account.people);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <input type="hidden" name="client_account_id" value={accountId ?? ""} />
      {withPeople && <input type="hidden" name="people" value={JSON.stringify(picked)} />}
      {account ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2 py-1 text-sm font-semibold text-accent">
            {account.name}
            <button
              type="button"
              aria-label={`Change client (${account.name})`}
              title="Change client"
              onClick={() => {
                setAccountId(null);
                setPicked([]);
                setTimeout(() => input.current?.focus(), 0);
              }}
              className="ml-0.5 rounded px-1 text-accent/70 hover:text-accent"
            >
              &times;
            </button>
          </span>
          {withPeople &&
            picked.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-xs text-ink">
                {p.name}
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => setPicked((list) => list.filter((x) => x.id !== p.id))}
                  className="text-ink-faint hover:text-danger"
                >
                  &times;
                </button>
              </span>
            ))}
          {withPeople &&
            account.people
              .filter((p) => !picked.some((x) => x.id === p.id))
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPicked((list) => [...list, p])}
                  className="rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-ink-faint hover:text-ink"
                >
                  + {p.name}
                </button>
              ))}
        </div>
      ) : (
        <div className="relative">
          <input
            ref={input}
            value={query}
            required={required}
            placeholder={placeholder}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, hits.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && open && hits[active]) {
                e.preventDefault();
                choose(hits[active]);
              } else if (e.key === "Escape") setOpen(false);
            }}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink"
          />
          {open && hits.length > 0 && (
            <ul id={listId} role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg">
              {hits.map((h, i) => (
                <li key={h.key} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(h)}
                    onMouseEnter={() => setActive(i)}
                    className={`flex w-full flex-col items-start px-3 py-1.5 text-left ${i === active ? "bg-bg" : ""}`}
                  >
                    <span className="text-sm font-semibold text-ink">{h.person ? h.person.name : h.account.name}</span>
                    <span className="text-xs text-ink-faint">
                      {h.person
                        ? `${h.account.name}${h.person.email ? ` · ${h.person.email}` : ""}`
                        : h.account.people.length
                          ? h.account.people.map((p) => p.name).join(", ")
                          : "No one signed up yet"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
