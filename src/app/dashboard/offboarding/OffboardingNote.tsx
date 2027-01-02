"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { deleteOffboardingNote, updateOffboardingNote } from "../client-service/actions";

// A saved offboarding note: plain text with its date right under it. Click
// it to change it; Save and Delete show while you're in it.
export function OffboardingNote({ id, body, date }: { id: string; body: string; date: string }) {
  const [text, setText] = useState(body);
  const [active, setActive] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);

  // As tall as its text.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  function run(action: (f: FormData) => Promise<void>) {
    const f = new FormData();
    f.set("id", id);
    f.set("body", text);
    start(async () => {
      await action(f);
      setActive(false);
      box.current?.blur();
    });
  }

  return (
    <div className="mt-3">
      <textarea
        ref={box}
        value={text}
        rows={1}
        aria-label="Note"
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setActive(true)}
        onBlur={() => {
          if (text === body) setActive(false);
        }}
        className="block w-full resize-none overflow-hidden bg-transparent p-0 text-sm leading-snug text-ink outline-none"
      />
      <div className="text-xs leading-tight text-ink-faint">{date}</div>
      {active && (
        <div className="mt-1 flex items-center gap-3 text-xs">
          <button
            type="button"
            disabled={pending || !text.trim()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(updateOffboardingNote)}
            className="font-semibold text-accent hover:underline disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            disabled={pending}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(deleteOffboardingNote)}
            className="font-semibold text-danger hover:underline disabled:opacity-50"
          >
            Delete
          </button>
          {text !== body && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setText(body);
                setActive(false);
                box.current?.blur();
              }}
              className="font-semibold text-ink-soft hover:text-ink"
            >
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
