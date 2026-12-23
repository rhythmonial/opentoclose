"use client";

import { useState } from "react";
import { contactHistory, type ContactHistory } from "./history-actions";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const hrs = (n: number) => `${Number(n.toFixed(2))} hr${n === 1 ? "" : "s"}`;

// A contact's payment and service history, loaded when it's opened.
export function ContactHistoryPanel({ contactId }: { contactId: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<ContactHistory | null>(null);
  const [error, setError] = useState("");

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !data) {
      const r = await contactHistory(contactId);
      if ("error" in r) setError(r.error);
      else setData(r);
    }
  };
  // What they've paid us, less refunds.
  const total = data ? data.payments.reduce((s, p) => s + p.amount_cents - p.refunded_cents, 0) : 0;
  // A membership from before the site (from its payments).
  const pastMembership = data?.payments.filter((p) => p.kind === "past_membership") ?? [];

  return (
    <div className="rounded-lg border border-border bg-bg">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-ink-soft"
        aria-expanded={open}
      >
        <span>
          Payments &amp; services
          {data && <span className="ml-1 rounded-full bg-surface px-1.5 py-px text-ink-faint">{money(total)}</span>}
        </span>
        <span aria-hidden>{open ? "\u25B4" : "\u25BE"}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-border px-3 py-2.5 text-sm">
          {error && <p className="text-xs text-danger">{error}</p>}
          {!data && !error && <p className="text-xs text-ink-faint">Loading...</p>}
          {data && (
            <>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Services</div>
                {data.audits.length === 0 && data.clients.length === 0 && pastMembership.length === 0 ? (
                  <p className="mt-1 text-xs text-ink-faint">No audits or setups yet.</p>
                ) : (
                  <ul className="mt-1 flex flex-col gap-1.5">
                    {data.clients.map((c) => (
                      <li key={c.id} className="flex flex-col">
                        <a href={`/dashboard/clients/${c.id}`} className="font-semibold text-accent hover:underline">
                          {c.setup}: {c.name}
                        </a>
                        {!c.past && (
                          <span className="text-xs text-ink-soft">
                            {hrs(c.hoursUsed)} used of {hrs(c.hoursPurchased)}
                            {c.expiring && ` · ${hrs(c.expiring.hours)} expire ${day(c.expiring.on)}`}
                          </span>
                        )}
                      </li>
                    ))}
                    {pastMembership.length > 0 && (
                      <li className="flex flex-col">
                        <span className="font-semibold text-ink">Past Membership</span>
                        <span className="text-xs text-ink-soft">Before the site</span>
                      </li>
                    )}
                    {data.audits.map((a) => (
                      <li key={a.id} className="flex flex-col">
                        <a href={`/admin/audits/${a.id}`} className="font-semibold text-accent hover:underline">
                          OTC Audit: {a.team_name}
                        </a>
                        <span className="text-xs text-ink-soft">
                          {a.status} · requested {day(a.requested)}
                          {a.delivered && ` · delivered ${day(a.delivered)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Payments</div>
                {data.payments.length === 0 ? (
                  <p className="mt-1 text-xs text-ink-faint">No payments yet.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-border rounded-md border border-border bg-surface">
                    {data.payments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 px-2.5 py-1.5 text-xs">
                        <span className="min-w-0 truncate text-ink">{p.description}</span>
                        <span className="shrink-0 text-ink-soft">
                          {money(p.amount_cents)}
                          {p.refunded_cents > 0 && <span className="text-danger"> ({money(p.refunded_cents)} refunded)</span>} ·{" "}
                          {p.kind.startsWith("past_") ? "before the site" : day(p.paid_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
