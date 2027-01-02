"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Page = { href: string; label: string; path: string; depth: number };

// A task's page link: a button that opens a searchable list of the site's
// pages (menu headings bold, pages plain, tabs and events in italics).
export function PagePicker({ groups, defaultValue, full = false }: { groups: { group: string; pages: Page[] }[]; defaultValue?: string | null; full?: boolean }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const all = useMemo(() => groups.flatMap((g) => g.pages), [groups]);
  const picked = all.find((p) => p.href === value);

  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  // Clear the pick when the form is reset (after a task is added).
  useEffect(() => {
    const form = box.current?.closest("form");
    const reset = () => setValue("");
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({
      ...g,
      pages: needle ? g.pages.filter((p) => `${g.group} ${p.path}`.toLowerCase().includes(needle)) : g.pages,
    }))
    .filter((g) => g.pages.length > 0);
  const choose = (href: string) => {
    setValue(href);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={box} className={`relative ${full ? "w-full" : "w-44"}`}>
      <input type="hidden" name="link" value={value} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-left text-sm text-ink"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`truncate ${picked || value ? "" : "text-ink-faint"}`}>{picked?.path ?? (value || "Page link")}</span>
        <span aria-hidden className="text-ink-faint">&#9662;</span>
      </button>
      {open && (
        // On a phone the list opens at the top of the screen, above the keyboard.
        <div className="fixed inset-x-3 top-3 z-50 rounded-xl border border-border bg-surface p-2 shadow-lg sm:absolute sm:inset-x-auto sm:left-0 sm:top-auto sm:z-30 sm:mt-1 sm:w-72">
          <input
            ref={search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter") {
                e.preventDefault();
                const first = shown[0]?.pages[0];
                if (first) choose(first.href);
              }
            }}
            placeholder="Search pages"
            className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink"
          />
          <ul role="listbox" className="mt-2 max-h-[40vh] overflow-y-auto text-sm sm:max-h-72">
            <li>
              <button type="button" onClick={() => choose("")} className="w-full rounded px-2 py-1 text-left text-ink-faint hover:bg-bg">
                No page link
              </button>
            </li>
            {shown.map((g) => (
              <li key={g.group} className="mt-1">
                <div className="px-2 pt-1 text-xs font-bold uppercase tracking-wide text-ink">{g.group}</div>
                <ul>
                  {g.pages.map((p) => (
                    <li key={p.href}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={p.href === value}
                        onClick={() => choose(p.href)}
                        style={{ paddingLeft: `${0.5 + p.depth * 0.9}rem` }}
                        className={`w-full rounded py-1 pr-2 text-left hover:bg-bg ${p.depth > 0 ? "italic text-ink-soft" : "text-ink"} ${
                          p.href === value ? "bg-accent-soft font-semibold text-accent" : ""
                        }`}
                      >
                        {p.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {shown.length === 0 && <li className="px-2 py-2 text-ink-faint">No pages match.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
