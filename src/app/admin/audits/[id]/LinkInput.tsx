"use client";

import { useState } from "react";
import { CopyIcon } from "@/components/CopyButton";

const INPUT =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";

// A link field with a copy icon to its right: copies what's typed, or the
// fallback link when the box is empty.
export function LinkInput({ name, initial, fallback }: { name: string; initial: string; fallback?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <span className="flex items-center gap-1.5">
      <input
        name={name}
        type="url"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="https://…"
        className={INPUT}
      />
      {value.trim() || fallback ? <CopyIcon text={value.trim() || fallback!} /> : <span className="w-5 shrink-0" aria-hidden />}
    </span>
  );
}
