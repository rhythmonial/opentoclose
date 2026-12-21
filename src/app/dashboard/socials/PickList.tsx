"use client";

import { useCallback, useRef, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { useClickAway } from "@/components/useClickAway";

// A dropdown for a video's captions, hashtags or call to action: tick any of
// the ones used before, or "Add new" at the bottom (saved with the video and
// offered on the next). Submits each picked one as `name`. With `single`,
// picking one replaces the last (the call to action).
export function PickList({
  name,
  label,
  options,
  selected,
  hashtags = false,
  single = false,
  addLabel = "Add a new caption",
  placeholder = "Write a new caption",
}: {
  name: string;
  label: string;
  options: string[];
  selected: string[];
  hashtags?: boolean;
  single?: boolean;
  addLabel?: string;
  placeholder?: string;
}) {
  const [all, setAll] = useState(() => Array.from(new Set([...selected, ...options])));
  const [picked, setPicked] = useState(() => new Set(selected));
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setAdding(false);
  }, []);
  useClickAway(ref, open, close);

  function add() {
    const items = hashtags
      ? draft
          .split(/[\s,]+/)
          .map((t) => t.replace(/[^\p{L}\p{N}_]/gu, ""))
          .filter(Boolean)
          .map((t) => `#${t}`)
      : [draft.trim()].filter(Boolean);
    if (items.length === 0) return;
    setAll((cur) => Array.from(new Set([...items, ...cur])));
    setPicked((cur) => new Set(single ? items.slice(0, 1) : [...cur, ...items]));
    setDraft("");
    setAdding(false);
    if (single) setOpen(false);
  }

  function toggle(o: string) {
    setPicked((cur) => {
      if (single) return new Set(cur.has(o) ? [] : [o]);
      const next = new Set(cur);
      if (next.has(o)) next.delete(o);
      else next.add(o);
      return next;
    });
    if (single) setOpen(false);
  }

  const chosen = all.filter((o) => picked.has(o));
  const summary =
    chosen.length === 0
      ? single
        ? "Pick one"
        : "None picked"
      : single
        ? chosen[0]
        : hashtags
          ? chosen.join(" ")
          : `${chosen.length} picked: ${chosen[0]}`;

  return (
    <div ref={ref} className="relative flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-soft">{label}</span>
        {chosen.length > 0 && <CopyButton text={chosen.join(hashtags ? " " : "\n\n")} />}
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2 text-left text-sm text-ink outline-none focus:border-accent"
      >
        <span className={`min-w-0 truncate ${chosen.length === 0 ? "text-ink-faint" : ""}`}>{summary}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0 text-ink-faint" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
          <ul className="max-h-64 overflow-y-auto">
            {all.length === 0 && <li className="px-3 py-2.5 text-xs text-ink-faint">Nothing saved yet.</li>}
            {all.map((o) => (
              <li key={o} className="border-b border-border-soft last:border-b-0">
                <label className="flex cursor-pointer items-start gap-2 px-3 py-2 text-sm font-normal text-ink hover:bg-bg">
                  <input
                    type={single ? "radio" : "checkbox"}
                    checked={picked.has(o)}
                    onChange={() => toggle(o)}
                    onClick={() => single && picked.has(o) && toggle(o)}
                    className="mt-1 h-3.5 w-3.5 shrink-0"
                  />
                  <span className={hashtags ? "" : "line-clamp-3 whitespace-pre-line"}>{o}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="border-t border-border bg-bg px-3 py-2">
            {!adding ? (
              <button type="button" onClick={() => setAdding(true)} className="text-sm font-semibold text-accent">
                + {addLabel}
              </button>
            ) : (
              <div className="flex items-start gap-2">
                {hashtags || single ? (
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        add();
                      }
                    }}
                    placeholder={hashtags ? "#hashtag, #another" : placeholder}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                ) : (
                  <textarea
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={3}
                    placeholder={placeholder}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                )}
                <button type="button" onClick={add} className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white">
                  Add
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {chosen.map((o) => (
        <input key={o} type="hidden" name={name} value={o} />
      ))}
    </div>
  );
}
