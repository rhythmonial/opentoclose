"use client";

import { useEffect, useRef, useState } from "react";

// Expense category: a box that lists the categories when clicked, narrows
// them as you type, and takes a new name (saved as a new category).
export function CategoryPicker({ categories, defaultValue, className }: { categories: string[]; defaultValue: string; className: string }) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  const q = value.trim().toLowerCase();
  const exact = categories.some((c) => c.toLowerCase() === q);
  const shown = exact ? categories : categories.filter((c) => c.toLowerCase().includes(q));
  return (
    <div ref={ref} className="relative">
      <input
        name="category"
        value={value}
        autoComplete="off"
        placeholder="Search or add"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className={`w-full ${className}`}
      />
      {open && (
        <ul className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-surface py-1 text-sm shadow-lg">
          {shown.map((c) => (
            <li key={c}>
              <button
                type="button"
                onClick={() => {
                  setValue(c);
                  setOpen(false);
                }}
                className={`block w-full px-3 py-1.5 text-left font-normal hover:bg-bg ${c === value ? "font-semibold text-accent" : "text-ink"}`}
              >
                {c}
              </button>
            </li>
          ))}
          {q && !exact && (
            <li className="border-t border-border-soft px-3 py-1.5 text-xs font-normal text-ink-faint">
              Saving adds &ldquo;{value.trim()}&rdquo; as a new category.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
