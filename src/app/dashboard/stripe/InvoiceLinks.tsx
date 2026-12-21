"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/supabase/types";
import { CopyIcon } from "@/components/CopyButton";
import { setUrlParam } from "@/lib/urlState";
import { createInvoiceLink, deleteInvoiceLink, turnOffInvoiceLink } from "./actions";

const INPUT = "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const KIND: Record<string, string> = {
  manual: "Made here",
  upsell: "Audit upsell",
  hourly: "Standard: hourly",
  bundle: "Standard: 10-hour bundle",
};
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

type Link = Tables<"payment_links">;

// The Stripe page's top: the heading with a + that opens the invoice link
// form, and the links made so far (collapsed), grouped into the ones made
// here and the ones sent out (audit upsells and the standard links).
export function InvoiceLinks({
  links,
  linksOpen,
  newOpen,
}: {
  links: Link[];
  linksOpen: boolean;
  newOpen: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState({ description: "", amount: "", email: "", adjustable: false });
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(newOpen);
  const mine = links.filter((l) => l.kind === "manual");
  const sent = links.filter((l) => l.kind !== "manual");

  function toggleCreating() {
    setUrlParam("new", creating ? null : "open");
    setCreating(!creating);
  }

  async function create() {
    setBusy(true);
    setError(null);
    setMade(null);
    const res = await createInvoiceLink(f);
    setBusy(false);
    if (!res.ok || !res.url) return setError(res.error ?? "Couldn't make the link.");
    setMade(res.url);
    setF({ description: "", amount: "", email: "", adjustable: false });
    router.refresh();
  }

  const row = (l: Link) => (
    <li
      key={l.id}
      className={`flex flex-wrap items-center gap-3 border-b border-border-soft px-4 py-2.5 last:border-b-0 ${l.active ? "" : "opacity-60"}`}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-ink">{l.description}</div>
        <div className="text-xs text-ink-faint">
          {KIND[l.kind] ?? l.kind}
          {l.email && <> &middot; {l.email}</>} &middot;{" "}
          {new Date(l.created_at).toLocaleDateString("en-US", {
            timeZone: "America/New_York",
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
          {!l.active && <> &middot; turned off</>}
        </div>
      </div>
      <span className="whitespace-nowrap text-sm font-semibold text-ink">
        {money(l.amount_cents)}
        {l.adjustable_quantity && <span className="font-normal text-ink-faint"> each</span>}
      </span>
      {l.active ? (
        <>
          <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent">
            Open &#8599;
          </a>
          <CopyIcon text={l.url} />
          <button
            type="button"
            onClick={async () => {
              if (!window.confirm("Turn this link off? It will stop taking payments.")) return;
              const res = await turnOffInvoiceLink(l.stripe_link_id);
              if (!res.ok) window.alert(res.error ?? "Couldn't turn it off.");
              else router.refresh();
            }}
            className="text-xs text-ink-faint underline"
          >
            Turn off
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm("Delete this link from the list? This can't be undone.")) return;
            const res = await deleteInvoiceLink(l.stripe_link_id);
            if (!res.ok) window.alert(res.error ?? "Couldn't delete it.");
            else router.refresh();
          }}
          className="text-xs font-semibold text-danger"
        >
          Delete
        </button>
      )}
    </li>
  );

  const group = (title: string, items: Link[]) => (
    <div className="border-b border-border last:border-b-0">
      <h3 className="bg-bg px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink-faint">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? <p className="px-4 py-4 text-sm text-ink-faint">None yet.</p> : <ul>{items.map(row)}</ul>}
    </div>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Stripe</h1>
        <button
          type="button"
          onClick={toggleCreating}
          aria-label={creating ? "Close the invoice link form" : "Create an invoice link"}
          aria-expanded={creating}
          title={creating ? "Close" : "Create an invoice link"}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-xl font-semibold leading-none text-white"
        >
          {creating ? "\u00d7" : "+"}
        </button>
      </div>
      <p className="mt-1.5 text-sm text-ink-soft">Invoice links to paste into emails, and the payments you&rsquo;ve received.</p>

      <section className="mt-6 flex flex-col gap-4">
        {creating && (
          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-display text-lg font-bold text-ink">Create an invoice link</h2>
            <p className="mt-1 text-xs text-ink-faint">A Stripe payment link that doesn&rsquo;t expire. Copy it into any email.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)]">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">What it&rsquo;s for (they see this when paying)</span>
                <input
                  value={f.description}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                  placeholder="OTC Setup - Intake form cleanup"
                  className={INPUT}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Amount</span>
                <input
                  value={f.amount}
                  onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.,$]/g, "") })}
                  inputMode="decimal"
                  placeholder="$250"
                  className={INPUT}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Client email (optional, for your records)</span>
                <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} type="email" className={INPUT} />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={f.adjustable}
                  onChange={(e) => setF({ ...f, adjustable: e.target.checked })}
                  className="h-4 w-4"
                />
                Let them choose how many (for per-hour or per-item amounts)
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={create}
                className="ml-auto rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Making…" : "Create link"}
              </button>
            </div>
            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
            {made && (
              <p className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
                Link ready: <span className="font-mono text-xs">{made}</span>
                <CopyIcon text={made} />
              </p>
            )}
          </div>
        )}

        <details
          open={linksOpen}
          onToggle={(e) => setUrlParam("links", (e.currentTarget as HTMLDetailsElement).open ? "open" : null)}
          className="rounded-xl border border-border bg-surface"
        >
          <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-3 px-4 py-3">
            <span className="font-display text-lg font-bold text-ink">Invoice links</span>
            <span className="text-xs text-ink-faint">
              {mine.length} created by you &middot; {sent.length} sent out
            </span>
          </summary>
          <div className="border-t border-border">
            {group("Ones I've created", mine)}
            {group("Ones sent out", sent)}
          </div>
        </details>
      </section>
    </>
  );
}
