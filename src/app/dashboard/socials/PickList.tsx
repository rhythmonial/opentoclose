"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";

// A multiple select for a video's captions or hashtags: tick any from the
// ones used before, or add a new one (which is then saved with the video and
// offered on the next). Submits each ticked one as `name`. With `single`,
// ticking one unticks the rest (the call to action).
export function PickList({
  name,
  label,
  options,
  selected,
  hashtags = false,
  single = false,
  placeholder = "Write a new caption",
}: {
  name: string;
  label: string;
  options: string[];
  selected: string[];
  hashtags?: boolean;
  single?: boolean;
  placeholder?: string;
}) {
  const [all, setAll] = useState(() => Array.from(new Set([...selected, ...options])));
  const [picked, setPicked] = useState(() => new Set(selected));
  const [draft, setDraft] = useState("");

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
  }

  const chosen = all.filter((o) => picked.has(o));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-soft">
          {label}
          {!single && <span className="font-normal text-ink-faint"> ({chosen.length} picked)</span>}
        </span>
        {chosen.length > 0 && <CopyButton text={chosen.join(hashtags ? " " : "\n\n")} />}
      </div>
      <div className="max-h-44 overflow-y-auto rounded-lg border border-border bg-surface">
        {all.length === 0 ? (
          <p className="px-3 py-3 text-xs text-ink-faint">Nothing saved yet. Add one below.</p>
        ) : (
          <ul>
            {all.map((o) => (
              <li key={o} className="border-b border-border-soft last:border-b-0">
                <label className="flex cursor-pointer items-start gap-2 px-3 py-1.5 text-sm font-normal text-ink">
                  <input
                    type="checkbox"
                    checked={picked.has(o)}
                    onChange={(e) =>
                      setPicked((cur) => {
                        const next = new Set(single ? [] : cur);
                        if (e.target.checked) next.add(o);
                        else next.delete(o);
                        return next;
                      })
                    }
                    className="mt-1 h-3.5 w-3.5 shrink-0"
                  />
                  <span className={hashtags ? "" : "line-clamp-3 whitespace-pre-line"}>{o}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      {chosen.map((o) => (
        <input key={o} type="hidden" name={name} value={o} />
      ))}
      <div className="flex items-start gap-2">
        {hashtags ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder="#hashtag, #another"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
          />
        ) : (
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            placeholder={placeholder}
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
          />
        )}
        <button
          type="button"
          onClick={add}
          className="shrink-0 rounded-lg border border-accent px-3 py-2 text-sm font-semibold text-accent"
        >
          Add
        </button>
      </div>
    </div>
  );
}
