"use client";

import { useState } from "react";
import { contactHistory, updatePaymentDates, type ContactHistory } from "./history-actions";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
// A date input's value (YYYY-MM-DD, Eastern) for a stored time.
const ymd = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : "");
type Payment = ContactHistory["payments"][number];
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
          Payments, services &amp; communications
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
              <details>
                <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                  Communications ({data.followUps.length})
                </summary>
                {data.followUps.length === 0 ? (
                  <p className="mt-1 text-xs text-ink-faint">Nothing logged yet. Follow-ups logged on Leads show here.</p>
                ) : (
                  <ul className="mt-1 flex flex-col gap-1.5">
                    {data.followUps.map((f) => (
                      <li key={f.id} className="text-xs">
                        <span className="font-semibold capitalize text-ink-soft">{f.channel}</span>{" "}
                        <span className="text-ink-faint">{day(f.occurred_at)}</span>
                        <p className="whitespace-pre-wrap text-ink">{f.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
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
                    {[...new Set(pastMembership.map((p) => p.description))].map((name) => {
                      const dated = pastMembership.filter((p) => p.description === name && !p.undated).map((p) => p.paid_at).sort();
                      return (
                        <li key={name} className="flex flex-col">
                          <span className="font-semibold text-ink">{name}</span>
                          <span className="text-xs text-ink-soft">
                            Before the site
                            {dated.length > 0 &&
                              ` · ${day(dated[0])}${dated.length > 1 && dated[dated.length - 1] !== dated[0] ? ` to ${day(dated[dated.length - 1])}` : ""}`}
                          </span>
                        </li>
                      );
                    })}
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
                      <PaymentRow
                        key={p.id}
                        payment={p}
                        onSaved={(next) => setData((d) => (d ? { ...d, payments: d.payments.map((x) => (x.id === p.id ? { ...x, ...next } : x)) } : d))}
                      />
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

// One payment: what, how much, when (and any refund). The pencil sets the
// date paid and the refund (amount and date).
function PaymentRow({ payment: p, onSaved }: { payment: Payment; onSaved: (p: Partial<Payment>) => void }) {
  const [editing, setEditing] = useState(false);
  const [paidOn, setPaidOn] = useState(p.undated ? "" : ymd(p.paid_at));
  const [refund, setRefund] = useState(p.refunded_cents ? String(p.refunded_cents / 100) : "");
  const [refundedOn, setRefundedOn] = useState(ymd(p.refunded_at));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const input = "rounded-md border border-border bg-bg px-2 py-1 text-xs text-ink";

  const save = async () => {
    setSaving(true);
    setError("");
    const r = await updatePaymentDates({ id: p.id, paidOn, refundedCents: Math.round(Number(refund || 0) * 100), refundedOn });
    setSaving(false);
    if ("error" in r) return setError(r.error);
    onSaved({ paid_at: r.paid_at, refunded_cents: r.refunded_cents, refunded_at: r.refunded_at, undated: r.undated });
    setEditing(false);
  };

  return (
    <li className="px-2.5 py-1.5 text-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-ink">{p.description}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-ink-soft">
          <span>
            {money(p.amount_cents)} · {p.undated ? `${new Date(p.paid_at).getUTCFullYear()} (no date)` : day(p.paid_at)}
            {p.refunded_cents > 0 && (
              <span className="text-danger">
                {" "}
                · {money(p.refunded_cents)} refunded{p.refunded_at ? ` ${day(p.refunded_at)}` : ""}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            aria-label="Set the date paid or refunded"
            title="Set the date paid or refunded"
            className="flex h-6 w-6 items-center justify-center rounded text-ink-faint hover:bg-bg hover:text-ink"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </span>
      </div>
      {editing && (
        <div className="mt-1.5 flex flex-wrap items-end gap-2 rounded-md bg-bg p-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-ink-soft">
            Paid on
            <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={input} />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-ink-soft">
            Refunded ($)
            <input
              type="number"
              min={0}
              step="0.01"
              max={p.amount_cents / 100}
              value={refund}
              onChange={(e) => setRefund(e.target.value)}
              placeholder="0"
              className={`${input} w-24`}
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-ink-soft">
            Refunded on
            <input type="date" value={refundedOn} onChange={(e) => setRefundedOn(e.target.value)} disabled={!Number(refund)} className={input} />
          </label>
          <button type="button" onClick={save} disabled={saving} className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white disabled:opacity-60">
            {saving ? "Saving..." : "Save"}
          </button>
          {error && <span className="text-danger">{error}</span>}
        </div>
      )}
    </li>
  );
}
