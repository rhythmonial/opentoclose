import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { money, requireStaffPage, shortDay } from "@/lib/staff";
import type Stripe from "stripe";
import { isPast, paymentKindLabel, REVENUE_GROUPS, revenueGroup } from "@/lib/paymentKinds";
import { getStripe } from "@/lib/stripe";
import { CopyIcon } from "@/components/CopyButton";
import { InvoiceLinks } from "../stripe/InvoiceLinks";

export const metadata: Metadata = { title: "Payments | OTC Setup with Josie" };

type Row = {
  id: string;
  paid_at: string;
  kind: string;
  description: string;
  amount_cents: number;
  refunded_cents: number;
  refunded_at: string | null;
  undated: boolean;
  stripe_payment_intent: string | null;
  stripe_session_id: string | null;
  email: string;
  contact_id: string | null;
  client_account_id: string | null;
  audit_id: string | null;
};

const yearOf = (iso: string) => Number(new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(0, 4));

const chargeStatus = (c: Stripe.Charge) =>
  c.refunded ? "Refunded" : c.amount_refunded > 0 ? "Partly refunded" : c.status === "succeeded" ? "Paid" : c.status === "failed" ? "Failed" : "Pending";
const intentOf = (c: Stripe.Charge) => (typeof c.payment_intent === "string" ? c.payment_intent : (c.payment_intent?.id ?? null));

// Finance > Payments: Stripe's invoice links, then every payment (through
// Stripe, and the ones from before the site) with Stripe's status and receipt
// where there is one, plus Stripe charges that aren't on a contact (like
// failed ones). Newest first, one year at a time (this year first), filtered
// by type or a search (?year=, ?group=, ?q=).
export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; q?: string; year?: string; links?: string; new?: string; older?: string }>;
}) {
  await requireStaffPage(true);
  const sp = await searchParams;
  const thisYear = yearOf(new Date().toISOString());
  const group = REVENUE_GROUPS.find((g) => g === sp.group) ?? "";
  const q = (sp.q ?? "").trim().toLowerCase();
  const db = createAdminClient();
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("contact_payments")
      .select("id, paid_at, kind, description, amount_cents, refunded_cents, refunded_at, undated, email, contact_id, client_account_id, audit_id, stripe_payment_intent, stripe_session_id")
      .order("paid_at", { ascending: false })
      .range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { data: links } = await db.from("payment_links").select("*").order("created_at", { ascending: false }).limit(200);
  // Stripe's recent charges, matched to payments by their payment intent.
  let charges: Stripe.Charge[] = [];
  let stripeError: string | null = null;
  try {
    charges = await getStripe().charges.list({ limit: 100 }).autoPagingToArray({ limit: 300 });
  } catch (err) {
    stripeError = err instanceof Error ? err.message : "Couldn't reach Stripe.";
  }
  // A payment and its Stripe charge: by payment intent, or else the charge
  // for the same amount closest in time (within 15 minutes). Matches found
  // that way are saved on the payment so they stay matched.
  // Payments from a Checkout session without a saved payment intent: ask
  // Stripe for the session's payment intent and save it (a few per visit).
  const missing = rows.filter((r) => !r.stripe_payment_intent && r.stripe_session_id).slice(0, 25);
  if (!stripeError && missing.length) {
    await Promise.all(
      missing.map(async (r) => {
        try {
          const session = await getStripe().checkout.sessions.retrieve(r.stripe_session_id!);
          const pi = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
          if (pi) {
            r.stripe_payment_intent = pi;
            await db.from("contact_payments").update({ stripe_payment_intent: pi }).eq("id", r.id).is("stripe_payment_intent", null);
          }
        } catch {
          // Leave it to the amount-and-time match below.
        }
      }),
    );
  }
  const chargeFor = new Map<string, Stripe.Charge>();
  const used = new Set<string>();
  const byIntent = new Map(charges.filter((c) => intentOf(c)).map((c) => [intentOf(c)!, c]));
  for (const r of rows) {
    const c = r.stripe_payment_intent ? byIntent.get(r.stripe_payment_intent) : undefined;
    if (c) {
      chargeFor.set(r.id, c);
      used.add(c.id);
    }
  }
  const learned: { id: string; pi: string }[] = [];
  for (const r of rows) {
    if (chargeFor.has(r.id) || r.stripe_payment_intent || r.undated) continue;
    const at = Date.parse(r.paid_at) / 1000;
    let best: Stripe.Charge | undefined;
    for (const c of charges) {
      if (used.has(c.id) || c.amount !== r.amount_cents || Math.abs(c.created - at) > 900) continue;
      if (!best || Math.abs(c.created - at) < Math.abs(best.created - at)) best = c;
    }
    if (best) {
      chargeFor.set(r.id, best);
      used.add(best.id);
      if (intentOf(best)) learned.push({ id: r.id, pi: intentOf(best)! });
    }
  }
  for (const l of learned) await db.from("contact_payments").update({ stripe_payment_intent: l.pi }).eq("id", l.id).is("stripe_payment_intent", null);
  const stripeOnly = charges.filter((c) => !used.has(c.id));
  const contactIds = [...new Set(rows.map((r) => r.contact_id).filter((x): x is string => Boolean(x)))];
  const accountIds = [...new Set(rows.map((r) => r.client_account_id).filter((x): x is string => Boolean(x)))];
  const [{ data: contacts }, { data: accounts }] = await Promise.all([
    contactIds.length
      ? db.from("email_contacts").select("id, first_name, last_name, company").in("id", contactIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string | null; last_name: string | null; company: string | null }[] }),
    accountIds.length
      ? db.from("client_accounts").select("id, name").in("id", accountIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const contactName = new Map(
    (contacts ?? []).map((c) => [c.id, [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company || ""]),
  );
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const who = (r: Row) => (r.contact_id && contactName.get(r.contact_id)) || r.email;

  const years = [...new Set([thisYear, ...rows.map((r) => yearOf(r.paid_at))])].sort((a, b) => b - a);
  const year = sp.year === "all" ? "all" : years.includes(Number(sp.year)) ? Number(sp.year) : thisYear;
  const shown = rows.filter(
    (r) =>
      (year === "all" || yearOf(r.paid_at) === year) &&
      (!group || revenueGroup(r.kind) === group) &&
      (!q ||
        [who(r), r.email, r.description, r.client_account_id ? accountName.get(r.client_account_id) : ""]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
  const stripeShown =
    group
      ? []
      : stripeOnly.filter((c) => {
          const at = new Date(c.created * 1000).toISOString();
          const text = [c.billing_details?.name, c.billing_details?.email, c.receipt_email, c.description].join(" ").toLowerCase();
          return (year === "all" || yearOf(at) === year) && (!q || text.includes(q));
        });
  // Both kinds of row, newest first.
  const table = [
    ...shown.map((r) => ({ at: r.paid_at, r, c: chargeFor.get(r.id) })),
    ...stripeShown.map((c) => ({ at: new Date(c.created * 1000).toISOString(), r: undefined, c })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const paid = shown.reduce((s, r) => s + r.amount_cents, 0);
  const refunded = shown.reduce((s, r) => s + r.refunded_cents, 0);
  // The three latest years show; older ones fold into an Older button
  // (?older=1 shows them, with a Newer button to fold them back).
  const recent = years.slice(0, 3);
  const olderYears = years.slice(3);
  const showOlder = olderYears.length > 0 && (sp.older === "1" || (typeof year === "number" && olderYears.includes(year)));
  const href = (g: string, y: number | "all" = year, older = showOlder) => {
    const p = new URLSearchParams();
    if (y !== thisYear) p.set("year", String(y));
    if (older) p.set("older", "1");
    if (g) p.set("group", g);
    if (q) p.set("q", q);
    const s = p.toString();
    return `/dashboard/payments${s ? `?${s}` : ""}`;
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-navy">Payments</h1>
        <div className="flex flex-wrap gap-1.5">
          {[...(showOlder ? years : recent), ...(olderYears.length ? [showOlder ? ("newer" as const) : ("older" as const)] : []), "all" as const].map((y) =>
            y === "older" || y === "newer" ? (
              <Link
                key={y}
                href={y === "older" ? href(group, year, true) : href(group, typeof year === "number" && olderYears.includes(year) ? thisYear : year, false)}
                className="rounded-lg border border-dashed border-border bg-surface px-3 py-1 text-sm font-semibold text-ink-soft hover:text-ink"
              >
                {y === "older" ? "Older" : "Newer"}
              </Link>
            ) : (
            <Link
              key={y}
              href={href(group, y)}
              aria-current={year === y ? "page" : undefined}
              className={`rounded-lg border px-3 py-1 text-sm font-semibold ${
                year === y ? "border-accent bg-accent text-white" : "border-border bg-surface text-ink-soft hover:text-ink"
              }`}
            >
              {y === "all" ? "All" : y}
            </Link>
            ),
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {(
          [
            ["Paid", money(paid), `${shown.length} payment${shown.length === 1 ? "" : "s"}`],
            ["Refunded", money(refunded), `${shown.filter((r) => r.refunded_cents > 0).length} refunded`],
            ["Net", money(paid - refunded), `${group || "All types"} · ${year === "all" ? "all years" : year}`],
          ] as const
        ).map(([label, value, sub]) => (
          <div key={label} className="min-w-0 rounded-xl border border-border bg-surface p-3 sm:p-4">
            <div className="text-xs font-semibold text-ink-soft">{label}</div>
            <div className="mt-1 truncate font-display text-base font-bold text-ink sm:text-2xl">{value}</div>
            <div className="mt-0.5 truncate text-[11px] text-ink-faint sm:text-xs">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-5">
        <InvoiceLinks links={links ?? []} linksOpen={sp.links === "open"} newOpen={sp.new === "open"} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {["", ...REVENUE_GROUPS].map((g) => (
          <Link
            key={g || "all"}
            href={href(g)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              group === g ? "border-accent bg-accent-soft text-accent" : "border-border text-ink-soft hover:text-ink"
            }`}
          >
            {g || "All"}
          </Link>
        ))}
        <form action="/dashboard/payments" className="ml-auto">
          {group && <input type="hidden" name="group" value={group} />}
          {year !== thisYear && <input type="hidden" name="year" value={String(year)} />}
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search name, email or item"
            className="w-60 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm text-ink"
          />
        </form>
      </div>

      {stripeError && (
        <p className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">Stripe: {stripeError}</p>
      )}
      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Date</th>
              <th className="px-3 py-2 font-semibold">Who</th>
              <th className="px-3 py-2 font-semibold">For</th>
              <th className="px-3 py-2 font-semibold">Type</th>
              <th className="px-3 py-2 text-right font-semibold">Amount</th>
              <th className="px-3 py-2 text-right font-semibold">Refunded</th>
              <th className="px-3 py-2 font-semibold">Stripe</th>
              <th className="px-3 py-2 font-semibold">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {table.map(({ r, c }) => {
              const status = c ? chargeStatus(c) : null;
              const cWho = c ? c.billing_details?.name || c.billing_details?.email || c.receipt_email || "\u2014" : "";
              const cEmail = c ? c.billing_details?.email || c.receipt_email : null;
              return (
                <tr key={r?.id ?? c!.id} className="border-b border-border-soft last:border-b-0">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">
                    {r ? (r.undated ? `${yearOf(r.paid_at)} (no date)` : shortDay(r.paid_at)) : shortDay(new Date(c!.created * 1000).toISOString())}
                    {r && isPast(r.kind) && <div className="text-[11px] text-ink-faint">Before the site</div>}
                  </td>
                  <td className="px-3 py-2">
                    {r ? (
                      <>
                        {r.client_account_id && accountName.get(r.client_account_id) ? (
                          <>
                            <Link href={`/dashboard/clients/${r.client_account_id}`} className="font-medium text-ink hover:text-accent">
                              {accountName.get(r.client_account_id)}
                            </Link>
                            <Link href={`/dashboard/contacts?q=${encodeURIComponent(r.email)}`} className="block text-xs text-ink-faint hover:text-accent">
                              {who(r)}
                              {cEmail && cEmail.toLowerCase() !== r.email.toLowerCase() ? ` (paid by ${c?.billing_details?.name || cEmail})` : ""}
                            </Link>
                          </>
                        ) : (
                          <>
                            <Link href={`/dashboard/contacts?q=${encodeURIComponent(r.email)}`} className="font-medium text-ink hover:text-accent">
                              {who(r)}
                            </Link>
                            <div className="text-xs text-ink-faint">
                              {r.email}
                              {cEmail && cEmail.toLowerCase() !== r.email.toLowerCase() ? ` (paid by ${c?.billing_details?.name || cEmail})` : ""}
                            </div>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="font-medium text-ink">{cWho}</div>
                        {cEmail && cEmail !== cWho && <div className="text-xs text-ink-faint">{cEmail}</div>}
                      </>
                    )}
                  </td>
                  <td className="max-w-[320px] px-3 py-2 text-ink-soft">
                    {r ? (
                      r.audit_id ? (
                        <Link href={`/admin/audits/${r.audit_id}`} className="hover:text-accent">
                          {r.description}
                        </Link>
                      ) : (
                        r.description
                      )
                    ) : (
                      c!.description || c!.statement_descriptor || "\u2014"
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-soft">{r ? paymentKindLabel(r.kind) : ""}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink">{money(r ? r.amount_cents : c!.amount)}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${(r ? r.refunded_cents : c!.amount_refunded) ? "text-danger" : "text-ink-faint"}`}>
                    {(r ? r.refunded_cents : c!.amount_refunded) ? money(r ? r.refunded_cents : c!.amount_refunded) : "\u2014"}
                    {r?.refunded_at && <div className="text-[11px] font-normal text-ink-faint">{shortDay(r.refunded_at)}</div>}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-xs font-semibold ${
                      status === "Paid" ? "text-success" : status === "Failed" ? "text-danger" : "text-ink-soft"
                    }`}
                  >
                    {status ?? ""}
                    {c && !r && <div className="text-[11px] font-normal text-ink-faint">Not on a contact</div>}
                  </td>
                  <td className="px-3 py-2">
                    {c?.receipt_url ? (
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
            {table.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No payments{group || q ? " match" : " yet"}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-faint">
        Totals count payments on contacts. Stripe&rsquo;s status and receipt show for its latest 300 charges; charges not on a contact (like failed ones) are listed
        under All.
      </p>
    </main>
  );
}
