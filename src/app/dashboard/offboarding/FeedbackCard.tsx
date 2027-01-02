"use client";

import { useState } from "react";
import { deleteFeedback, setFeedbackReviewed, updateFeedback } from "../client-service/actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";

// A feedback card: clicking it opens its edit form (delete sits beside Save
// and Cancel). Its last line: who added it and when, and the reviewed
// checkbox (off the dashboard once checked).
// Feedback we added can be changed; a client's can only get our note.
export function FeedbackCard({
  id,
  addedBy,
  ours,
  name,
  rating,
  comment,
  note,
  reviewed,
  children,
}: {
  children: React.ReactNode;
  id: string;
  addedBy: string;
  ours: boolean;
  name: string;
  rating: number | null;
  comment: string;
  note: string;
  reviewed: boolean;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <li
      onClick={(e) => {
        if (editing || (e.target as Element).closest("a, button, form, input, select, textarea")) return;
        setEditing(true);
      }}
      className={`rounded-xl border bg-surface px-4 py-3 ${editing ? "border-accent" : "cursor-pointer border-border hover:border-accent/50"}`}
    >
      {children}
      <div className="mt-1 flex items-center gap-1">
        <span className="flex-1 text-xs text-ink-faint">{addedBy}</span>
        {note && (
          <span title={note} aria-label="Has a note" className="flex h-7 w-6 items-center justify-center text-accent">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
              <path d="M14 3v6h6M8 13h8M8 17h5" />
            </svg>
          </span>
        )}
        <form action={setFeedbackReviewed}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="reviewed" value={reviewed ? "0" : "1"} />
          <button
            type="submit"
            aria-label={reviewed ? "Mark not reviewed" : "Mark reviewed"}
            title={reviewed ? "Reviewed (click to undo)" : "Mark reviewed (takes it off the dashboard)"}
            className={`ml-1 flex h-5 w-5 items-center justify-center rounded-md border ${
              reviewed ? "border-success bg-success text-white" : "border-border bg-bg hover:border-accent"
            }`}
          >
            {reviewed && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m5 12 5 5 9-11" />
              </svg>
            )}
          </button>
        </form>
      </div>
      {editing && (
        <form
          action={async (f) => {
            await updateFeedback(f);
            setEditing(false);
          }}
          className="mt-2 flex flex-col gap-2 border-t border-border-soft pt-3"
        >
          <input type="hidden" name="id" value={id} />
          {ours && (
            <>
              <div className="flex flex-wrap gap-2">
                <input name="name" defaultValue={name} placeholder="Who said it" aria-label="Who said it" className={`${INPUT} min-w-[180px] flex-1`} />
                <select name="rating" defaultValue={rating ?? ""} aria-label="Rating" className={INPUT}>
                  <option value="">No rating</option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} star{n === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              </div>
              <textarea name="comment" defaultValue={comment} rows={3} required placeholder="What they said" aria-label="What they said" className={INPUT} />
            </>
          )}
          <textarea name="note" defaultValue={note} rows={2} placeholder="Our note (only we see it)" aria-label="Our note" className={INPUT} />
          <div className="flex items-center gap-3">
            <button
              type="submit"
              formAction={deleteFeedback}
              formNoValidate
              aria-label="Delete this feedback"
              title="Delete"
              className="mr-auto flex h-7 w-7 items-center justify-center rounded-md text-ink-faint hover:bg-danger/10 hover:text-danger"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
              </svg>
            </button>
            <button type="button" onClick={() => setEditing(false)} className="text-xs font-semibold text-ink-soft hover:text-ink">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              Save
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
