"use client";

import { useState } from "react";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";

// When a template task is due: [days] [before/after] [a date or a task], then
// which date (launch, voting closes, event date) or which template task.
export function WhenFields({
  days = 0,
  dir = "after",
  kind = "date",
  dateAnchor = "launch",
  afterItemId = "",
  tasks,
}: {
  days?: number;
  dir?: string;
  kind?: string;
  dateAnchor?: string;
  afterItemId?: string;
  tasks: { id: string; title: string }[];
}) {
  const [k, setK] = useState(tasks.length ? kind : "date");
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <input type="number" name="days" min={0} defaultValue={days} className={`${INPUT} w-16`} aria-label="Number of days" />
      <span className="text-sm text-ink-soft">days</span>
      {k === "task" ? (
        <>
          <input type="hidden" name="dir" value="after" />
          <span className="text-sm text-ink-soft">after</span>
        </>
      ) : (
        <select name="dir" defaultValue={dir} className={INPUT} aria-label="Before or after">
          <option value="after">after</option>
          <option value="before">before</option>
        </select>
      )}
      <select name="kind" value={k} onChange={(e) => setK(e.target.value)} className={INPUT} aria-label="A date or a task">
        <option value="date">a date</option>
        {tasks.length > 0 && <option value="task">a task is done</option>}
      </select>
      {k === "task" ? (
        <select name="after_item_id" defaultValue={afterItemId || tasks[0]?.id} className={`${INPUT} max-w-[220px]`} aria-label="Task">
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      ) : (
        <select name="date_anchor" defaultValue={dateAnchor} className={INPUT} aria-label="Date">
          <option value="launch">Launch date</option>
          <option value="poll_close">Voting closes (event)</option>
          <option value="event_date">Event date</option>
        </select>
      )}
    </span>
  );
}
