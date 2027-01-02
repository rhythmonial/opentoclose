"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { setUrlParam } from "@/lib/urlState";
import { addFollowUp, deleteFollowUp } from "../../leads/actions";

export type LeadSummary = {
  name: string;
  email: string;
  phone: string | null;
  source: string;
  status: string;
  added: string;
  updated: string;
  quietDays: number;
  notes: string | null;
  lines: string[];
};
export type FollowUp = { id: string; channel: string; body: string; occurred_at: string; remind_on: string | null };

const CHANNELS: [string, string][] = [
  ["call", "Call"],
  ["email", "Email"],
  ["text", "Text"],
  ["meeting", "Meeting"],
  ["social", "Social media"],
  ["note", "Note"],
];
const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "America/New_York" });
const noop = () => () => {};

// A lead's row: clicking anywhere on it (but its controls) opens the
// follow-up popup: what's going on, the service it's about, a place to log
// a call, email or text, and what's been logged (also on their contact
// record). Open in the address (?lead=), so the dashboard can link to it.
export function LeadRow({
  id,
  initialOpen,
  summary,
  service,
  followUps,
  children,
}: {
  id: string;
  initialOpen: boolean;
  summary: LeadSummary;
  service: { href: string; label: string } | null;
  followUps: FollowUp[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const show = (to: boolean) => {
    setOpen(to);
    setUrlParam("lead", to ? id : null);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setUrlParam("lead", null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  return (
    <>
      <tr
        id={`lead-${id}`}
        onClick={(e) => {
          if ((e.target as Element).closest("a, button, select, input, textarea, label, form")) return;
          show(true);
        }}
        className="scroll-mt-4 cursor-pointer border-b border-border-soft last:border-0 hover:bg-bg target:bg-accent-soft"
      >
        {children}
      </tr>
      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && show(false)}>
            <div role="dialog" aria-modal="true" aria-labelledby={`lead-title-${id}`} className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
                <div className="min-w-0">
                  <h2 id={`lead-title-${id}`} className="text-[15px] font-bold text-ink">
                    Follow up with {summary.name || summary.email}
                  </h2>
                  <p className="text-xs text-ink-soft">
                    <a href={`mailto:${summary.email}`} className="text-accent hover:underline">
                      {summary.email}
                    </a>
                    {summary.phone && (
                      <>
                        {" · "}
                        <a href={`tel:${summary.phone}`} className="text-accent hover:underline">
                          {summary.phone}
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => show(false)} aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-faint hover:bg-bg hover:text-ink">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-ink-faint">What&rsquo;s going on</h3>
                <p className="mt-1 text-sm text-ink">
                  {summary.source} lead, added {summary.added}. Status: <span className="font-semibold">{summary.status}</span>.{" "}
                  {followUps.length
                    ? `Last follow-up ${day(followUps[0].occurred_at)} (${CHANNELS.find((c) => c[0] === followUps[0].channel)?.[1] ?? "Note"}).`
                    : "No follow-ups logged yet."}{" "}
                  {summary.quietDays >= 7 && <span className="text-danger">No change in {summary.quietDays} days.</span>}
                </p>
                {summary.notes && <p className="mt-1.5 whitespace-pre-line rounded-md bg-bg px-2.5 py-1.5 text-xs text-ink-soft">{summary.notes}</p>}
                {summary.lines.length > 0 && (
                  <ul className="mt-1.5 text-xs text-ink-soft">
                    {summary.lines.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
                {service && (
                  <Link href={service.href} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
                    {service.label} &rarr;
                  </Link>
                )}

                <form action={addFollowUp} key={followUps.length} className="mt-4 flex flex-col gap-2 rounded-xl border border-border bg-bg p-3">
                  <input type="hidden" name="lead_id" value={id} />
                  <div className="flex flex-wrap gap-2">
                    <select name="channel" defaultValue="email" aria-label="How" className={INPUT}>
                      {CHANNELS.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <input type="date" name="occurred_on" defaultValue={today} aria-label="When" className={INPUT} />
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                      Remind me on
                      <input type="date" name="remind_on" min={today} className={INPUT} />
                    </label>
                  </div>
                  <textarea name="body" required rows={3} placeholder="What happened, and what's next" className={INPUT} />
                  <button type="submit" className="self-start rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
                    Log follow-up
                  </button>
                </form>

                <h3 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink-faint">Follow-ups ({followUps.length})</h3>
                <ul className="mt-1.5 flex flex-col gap-2">
                  {followUps.map((f) => (
                    <li key={f.id} className="rounded-lg border border-border-soft px-3 py-2">
                      <div className="flex items-center gap-2 text-xs text-ink-faint">
                        <span className="font-semibold text-ink-soft">{CHANNELS.find((c) => c[0] === f.channel)?.[1] ?? "Note"}</span>
                        <span>{day(f.occurred_at)}</span>
                        {f.remind_on && <span className="text-accent">Remind {day(`${f.remind_on}T12:00:00-05:00`)}</span>}
                        <form action={deleteFollowUp} className="ml-auto">
                          <input type="hidden" name="id" value={f.id} />
                          <button type="submit" className="text-xs font-semibold text-ink-faint hover:text-danger">
                            Delete
                          </button>
                        </form>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink">{f.body}</p>
                    </li>
                  ))}
                  {followUps.length === 0 && <li className="text-xs text-ink-faint">Nothing logged yet.</li>}
                </ul>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
