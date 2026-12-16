"use client";

import { useState } from "react";
import { CopyIcon } from "@/components/CopyButton";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE, isBundleHours, upsellAmount } from "@/lib/audits";

const INPUT =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

// The upsell's hours, and beside it the amount: hours at the hourly rate,
// less the audit fee (credited toward the work).
export function UpsellFields({
  initial,
  fee,
  payLink,
  hourlyUrl,
  bundleUrl,
}: {
  initial: string;
  fee: number;
  // The saved amount's Stripe pay link (copy it into an email).
  payLink: { url: string; amount: number } | null;
  // This audit's checkout links, with the audit fee credited (hours or
  // bundles of their choosing).
  hourlyUrl: string;
  bundleUrl: string;
}) {
  const [hours, setHours] = useState(initial);
  const amount = upsellAmount(Number(hours) || null, fee);
  return (
    <div className="flex flex-col gap-3">
    <div className="grid grid-cols-2 gap-x-6">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Upsell hours</span>
        <input
          name="upsell_hours"
          inputMode="decimal"
          value={hours}
          onChange={(e) => setHours(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="0"
          className={INPUT}
        />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Amount</span>
        <span className="flex flex-wrap items-center gap-x-1 py-2 text-sm text-ink">
          {amount === null ? "—" : money(amount)}
          {amount !== null && payLink && payLink.amount === amount && <CopyIcon text={payLink.url} />}
          {amount !== null && (
            <span className="text-xs text-ink-faint">
              {" "}
              {isBundleHours(Number(hours))
                ? `(${Number(hours) / UPSELL_BUNDLE.hours} × 10-hour bundle at ${money(UPSELL_BUNDLE.price)} − ${money(fee)} credit)`
                : `(${hours} hrs × ${money(UPSELL_HOURLY_RATE)} − ${money(fee)} credit)`}
            </span>
          )}
        </span>
        {amount !== null && (!payLink || payLink.amount !== amount) && (
          <span className="text-xs text-ink-faint">Save to make the pay link.</span>
        )}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink">
      <span className="font-medium">Links with {money(fee)} credit:</span>
      <span className="flex items-center gap-1">
        Hourly <CopyIcon text={hourlyUrl} />
      </span>
      <span className="flex items-center gap-1">
        10-hour bundle <CopyIcon text={bundleUrl} />
      </span>
    </div>
    </div>
  );
}
