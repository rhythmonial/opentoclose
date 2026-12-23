import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { CopyIcon } from "@/components/CopyButton";
import { InvoiceLinks } from "./InvoiceLinks";
import { RefreshLinkTerms } from "./RefreshLinkTerms";

export const metadata: Metadata = { title: "Stripe | OTC Setup with Josie" };

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (unix: number) =>
  new Date(unix * 1000).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });

// Stripe: invoice links (payment links to paste into emails; made by hand
// here, for audit upsells, and the standard hourly and bundle ones) and the
// payments received, newest first, 50 at a time.
export default async function StripePage({ searchParams }: { searchParams: Promise<{ after?: string; links?: string; new?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const { after, links: linksParam, new: newParam } = await searchParams;
  const { data: links } = await supabase.from("payment_links").select("*").order("created_at", { ascending: false }).limit(200);

  let charges: Stripe.Charge[] = [];
  let more = false;
  let stripeError: string | null = null;
  try {
    const res = await getStripe().charges.list({
      limit: 50,
      ...(after && /^ch_|^py_/.test(after) ? { starting_after: after } : {}),
    });
    charges = res.data;
    more = res.has_more;
  } catch (err) {
    stripeError = err instanceof Error ? err.message : "Couldn't reach Stripe.";
  }

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <InvoiceLinks links={links ?? []} linksOpen={linksParam === "open"} newOpen={newParam === "open"} />
      <div className="mt-2 flex justify-end">
        <RefreshLinkTerms />
      </div>

      <section className="mt-10">
        <h2 className="font-display text-lg font-bold text-ink">Payments received</h2>
        {stripeError ? (
          <p className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{stripeError}</p>
        ) : charges.length === 0 ? (
          <p className="mt-3 text-sm text-ink-faint">No payments yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="border-b border-border text-xs text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">From</th>
                  <th className="px-3 py-2 font-semibold">For</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((c) => {
                  const status = c.refunded
                    ? "Refunded"
                    : c.amount_refunded > 0
                      ? `Partly refunded (${money(c.amount_refunded)})`
                      : c.status === "succeeded"
                        ? "Paid"
                        : c.status === "failed"
                          ? "Failed"
                          : "Pending";
                  const who = c.billing_details?.name || c.billing_details?.email || c.receipt_email || "—";
                  const email = c.billing_details?.email || c.receipt_email;
                  return (
                    <tr key={c.id} className="border-b border-border-soft last:border-b-0">
                      <td className="whitespace-nowrap px-3 py-2 text-ink-soft">{day(c.created)}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-ink">{who}</div>
                        {email && email !== who && <div className="text-xs text-ink-faint">{email}</div>}
                      </td>
                      <td className="px-3 py-2 text-ink-soft">{c.description || c.statement_descriptor || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-ink">{money(c.amount)}</td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-xs font-semibold ${status === "Paid" ? "text-success" : status === "Failed" ? "text-danger" : "text-ink-soft"}`}
                      >
                        {status}
                      </td>
                      <td className="px-3 py-2">
                        {c.receipt_url ? (
                          <span className="flex items-center gap-1">
                            <a href={c.receipt_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent">
                              View &#8599;
                            </a>
                            <CopyIcon text={c.receipt_url} />
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex gap-4 text-sm">
          {after && (
            <Link href="/dashboard/stripe" className="font-semibold text-accent">
              &larr; Newest
            </Link>
          )}
          {more && charges.length > 0 && (
            <Link href={`/dashboard/stripe?after=${charges[charges.length - 1].id}`} className="font-semibold text-accent">
              Older &rarr;
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
