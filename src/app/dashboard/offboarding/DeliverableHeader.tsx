"use client";

import { useRef, useState, useTransition } from "react";
import { updateDeliverable } from "../client-service/actions";

const mmdd = (ymd: string | null) => (ymd ? `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}` : "No date");

// The deliverable's name (a pencil to rename it shows while the tile is open)
// and its date (click it to change it), in the tile's header. Clicks here
// don't open or close the tile.
export function DeliverableTitle({ id, title, company }: { id: string | null; title: string; company: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const [, start] = useTransition();

  function save() {
    setEditing(false);
    const next = value.trim();
    if (!id || !next || next === title) {
      setValue(title);
      return;
    }
    const f = new FormData();
    f.set("id", id);
    f.set("title", next);
    start(() => updateDeliverable(f));
  }

  return (
    <span className="min-w-0 flex-1">
      {editing ? (
        <input
          autoFocus
          value={value}
          aria-label="Deliverable name"
          onClick={(e) => e.preventDefault()}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") {
              setValue(title);
              setEditing(false);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " ") e.preventDefault();
          }}
          className="w-full rounded-md border border-border bg-bg px-2 py-0.5 font-semibold text-ink outline-none focus:border-accent"
        />
      ) : (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-semibold text-ink">{value}</span>
          {id && (
            <button
              type="button"
              aria-label="Rename the deliverable"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setEditing(true);
              }}
              className="hidden shrink-0 text-ink-faint hover:text-accent group-open:inline-flex"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          )}
        </span>
      )}
      <span className="block truncate text-xs text-ink-faint">{company}</span>
    </span>
  );
}

export function DeliverableDate({ id, date, late }: { id: string | null; date: string | null; late: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [, start] = useTransition();
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        disabled={!id}
        title="Change the date"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const el = input.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.focus();
          }
        }}
        className={`text-xs tabular-nums hover:text-accent ${late ? "font-semibold text-danger" : "text-ink-soft"}`}
      >
        {mmdd(date)}
      </button>
      <input
        ref={input}
        type="date"
        tabIndex={-1}
        aria-label="Deliverable date"
        defaultValue={date ?? ""}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          if (!id) return;
          const f = new FormData();
          f.set("id", id);
          f.set("due_date", e.target.value);
          start(() => updateDeliverable(f));
        }}
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
      />
    </span>
  );
}
