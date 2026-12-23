"use client";

import { useRef, useState } from "react";

// The down arrow by a pillar's name in the step builder: opens every
// section and lesson in the pillar, or closes them again. It works on the
// <details> marked data-group="pillar" around it and the "section" and
// "item" ones inside. A lesson with unsaved changes stays open.
export function ExpandAllButton({ name }: { name: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  return (
    <button
      ref={ref}
      type="button"
      title={expanded ? `Collapse everything in ${name}` : `Expand everything in ${name}`}
      aria-label={expanded ? `Collapse everything in ${name}` : `Expand everything in ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const pillar = ref.current?.closest<HTMLDetailsElement>('details[data-group="pillar"]');
        if (!pillar) return;
        const inner = Array.from(
          pillar.querySelectorAll<HTMLDetailsElement>('details[data-group="section"], details[data-group="item"]'),
        );
        const open = !pillar.open || inner.some((d) => !d.open);
        pillar.open = true;
        for (const d of inner) {
          if (open) d.open = true;
          else if (!d.dataset.dirty) d.open = false;
        }
        setExpanded(open);
      }}
      className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md align-middle text-ink-faint hover:bg-surface hover:text-ink"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className={expanded ? "rotate-180 transition-transform" : "transition-transform"}
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  );
}
