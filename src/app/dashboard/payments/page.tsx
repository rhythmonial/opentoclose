import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { money, requireStaffPage, shortDay } from "@/lib/staff";
import { isPast, paymentKindLabel, REVENUE_GROUPS, revenueGroup } from "@/lib/paymentKinds";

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
  email: string;
  contact_id: string | null;
  client_account_id: string | null;
  audit_id: string | null;
};

const yearOf = (iso: string) => Number(new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(0, 4));

// Finance > Payments: every payment through Stripe (and the ones from before
// the site), newest first, with refunds. One year at a time (this year
// first), filtered by type or a search (?year=, ?group=, ?q=).
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ group?: string; q?: string; year?: string }> }) {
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
      .select("id, paid_at, kind, description, amount_cents, refunded_cents, refunded_at, undated, email, contact_id, client_account_id, audit_id")
      .order("paid_at", { ascending: false })
      .range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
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
  const paid = shown.reduce((s, r) => s + r.amount_cents, 0);
  const refunded = shown.reduce((s, r) => s + r.refunded_cents, 0);
  const href = (g: string, y: number | "all" = year) => {
    const p = new URLSearchParams();
    if (y !== thisYear) p.set("year", String(y));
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
          {[...years, "all" as const].map((y) => (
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
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            ["Paid", money(paid), `${shown.length} payment${shown.length === 1 ? "" : "s"}`],
            ["Refunded", money(refunded), `${shown.filter((r) => r.refunded_cents > 0).length} refunded`],
            ["Net", money(paid - refunded), `${group || "All types"} · ${year === "all" ? "all years" : year}`],
          ] as const
        ).map(([label, value, sub]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs font-semibold text-ink-soft">{label}</div>
            <div className="mt-1 font-display text-2xl font-bold text-ink">{value}</div>
            <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
          </div>
        ))}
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

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Date</th>
              <th className="px-3 py-2 font-semibold">Who</th>
              <th className="px-3 py-2 font-semibold">For</th>
              <th className="px-3 py-2 font-semibold">Type</th>
              <th className="px-3 py-2 text-right font-semibold">Amount</th>
              <th className="px-3 py-2 text-right font-semibold">Refunded</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-b border-border-soft last:border-b-0">
                <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">
                  {r.undated ? `${yearOf(r.paid_at)} (no date)` : shortDay(r.paid_at)}
                  {isPast(r.kind) && <div className="text-[11px] text-ink-faint">Before the site</div>}
                </td>
                <td className="px-3 py-2">
                  <Link href={`/dashboard/contacts?q=${encodeURIComponent(r.email)}`} className="font-medium text-ink hover:text-accent">
                    {who(r)}
                  </Link>
                  {r.client_account_id && accountName.get(r.client_account_id) && (
                    <Link href={`/dashboard/clients/${r.client_account_id}`} className="block text-xs text-ink-faint hover:text-accent">
                      {accountName.get(r.client_account_id)}
                    </Link>
                  )}
                </td>
                <td className="max-w-[320px] px-3 py-2 text-ink-soft">
                  {r.audit_id ? (
                    <Link href={`/admin/audits/${r.audit_id}`} className="hover:text-accent">
                      {r.description}
                    </Link>
                  ) : (
                    r.description
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-soft">{paymentKindLabel(r.kind)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink">{money(r.amount_cents)}</td>
                <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${r.refunded_cents ? "text-danger" : "text-ink-faint"}`}>
                  {r.refunded_cents ? money(r.refunded_cents) : "\u2014"}
                  {r.refunded_at && <div className="text-[11px] font-normal text-ink-faint">{shortDay(r.refunded_at)}</div>}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No payments{group || q ? " match" : " yet"}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
