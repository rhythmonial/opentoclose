"use client";

import { useState } from "react";

// One or more date-and-time inputs (Eastern time), sent as "starts_at".
export function DateTimeInputs({ inputClass }: { inputClass: string }) {
  const [rows, setRows] = useState([0]);
  return (
    <div className="flex flex-col gap-2">
      {rows.map((key) => (
        <div key={key} className="flex items-center gap-2">
          <input name="starts_at" type="datetime-local" className={inputClass} aria-label="Date and time (ET)" />
          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => setRows((r) => r.filter((k) => k !== key))}
              className="text-sm text-ink-faint hover:text-danger"
              aria-label="Remove this time"
            >
              ×
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setRows((r) => [...r, Math.max(...r) + 1])}
        className="self-start text-xs font-semibold text-accent hover:underline"
      >
        + Another date and time
      </button>
    </div>
  );
}
