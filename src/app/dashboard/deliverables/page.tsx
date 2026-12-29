import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ClientPicker } from "@/components/ClientPicker";
import { clientDirectory, parsePeople } from "@/lib/clientDirectory";
import { requireStaffPage, shortDay, todayISO } from "@/lib/staff";
import { DELIVERABLE_STATUS } from "@/lib/clientService";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { addDeliverable, deleteDeliverable, updateDeliverable } from "../client-service/actions";

export const metadata: Metadata = { title: "Deliverables | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";

// Clients > Deliverables: what we owe each client and where it stands, plus
// audit reports. Open ones first, by due date. Filter by client or status
// (?client=, ?status=).
export default async function DeliverablesPage({ searchParams }: { searchParams: Promise<{ client?: string; status?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const db = createAdminClient();
  const [{ data: accounts }, { data: deliverables }, { data: audits }] = await Promise.all([
    db.from("client_accounts").select("id, name, status").order("name"),
    db.from("client_deliverables").select("*").order("due_date", { ascending: true, nullsFirst: false }),
    db
      .from("audit_requests")
      .select("id, team_name, name, status, created_at, delivered_at, client_account_id")
      .in("status", ["received", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const client = (accounts ?? []).find((a) => a.id === sp.client)?.id ?? "";
  const status = sp.status && (sp.status in DELIVERABLE_STATUS || sp.status === "open") ? sp.status : "open";
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const pickable = (await clientDirectory()).filter((a) => a.status !== "churned" && a.status !== "completed");
  const today = todayISO();
  const isOpen = (s: string) => s === "not_started" || s === "in_progress";
  const shown = (deliverables ?? []).filter(
    (d) => (!client || d.client_account_id === client) && (status === "all" || (status === "open" ? isOpen(d.status) : d.status === status)),
  );
  const openAudits = (audits ?? []).filter((a) => !a.delivered_at && (!client || a.client_account_id === client));
  const href = (s: string) => `/dashboard/deliverables?status=${s}${client ? `&client=${client}` : ""}`;
  const statusOptions = Object.entries(DELIVERABLE_STATUS).map(([value, s]) => ({ value, label: s.label }));

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Deliverables</h1>

      <form action={addDeliverable} className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="min-w-[240px] flex-1">
          <ClientPicker accounts={pickable} required defaultAccountId={client || null} />
        </div>
        <input name="title" required placeholder="What we're delivering" className={`${INPUT} min-w-[200px] flex-1`} />
        <input type="date" name="due_date" className={INPUT} aria-label="Due date" />
        <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {[["open", "Open"], ...Object.entries(DELIVERABLE_STATUS).map(([k, v]) => [k, v.label]), ["all", "All"]].map(([k, l]) => (
          <Link
            key={k}
            href={href(k)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              status === k ? "border-accent bg-accent-soft text-accent" : "border-border text-ink-soft hover:text-ink"
            }`}
          >
            {l}
          </Link>
        ))}
        <form action="/dashboard/deliverables" className="ml-auto flex items-center gap-2">
          <input type="hidden" name="status" value={status} />
          <select name="client" defaultValue={client} className={INPUT}>
            <option value="">All clients</option>
            {(accounts ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            Show
          </button>
        </form>
      </div>

      <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">
        {shown.map((d) => {
          const late = isOpen(d.status) && d.due_date && d.due_date < today;
          return (
            <li key={d.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">{d.title}</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
                  <Link href={`/dashboard/clients/${d.client_account_id}`} className="text-accent hover:underline">
                    {accountName.get(d.client_account_id) ?? "Client"}
                  </Link>
                  {d.due_date && (
                    <span className={late ? "font-semibold text-danger" : "text-ink-soft"}>
                      {late ? "Was due" : "Due"} {shortDay(d.due_date)}
                    </span>
                  )}
                  {d.delivered_at && <span className="text-ink-faint">Delivered {shortDay(d.delivered_at)}</span>}
                </div>
                {parsePeople(d.people).length > 0 && (
              <div className="mt-0.5 text-xs text-ink-faint">With {parsePeople(d.people).map((p) => p.name).join(", ")}</div>
            )}
                {d.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{d.notes}</p>}
              </div>
              <form action={updateDeliverable}>
                <input type="hidden" name="id" value={d.id} />
                <AutoSubmitSelect
                  name="status"
                  label="Status"
                  defaultValue={d.status}
                  options={statusOptions}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${DELIVERABLE_STATUS[d.status]?.style ?? ""}`}
                />
              </form>
              <details className="relative">
                <summary className="cursor-pointer list-none px-1 text-xs font-semibold text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
                  Edit
                </summary>
                <div className="absolute right-0 z-20 mt-1 w-72 rounded-xl border border-border bg-surface p-3 shadow-lg">
                  <form action={updateDeliverable} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={d.id} />
                    <input name="title" defaultValue={d.title} required className={INPUT} />
                    <input type="date" name="due_date" defaultValue={d.due_date ?? ""} className={INPUT} aria-label="Due date" />
                    <textarea name="notes" defaultValue={d.notes} rows={3} placeholder="Notes" className={INPUT} />
                    <button type="submit" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white">
                      Save
                    </button>
                  </form>
                  <form action={deleteDeliverable} className="mt-2 text-right">
                    <input type="hidden" name="id" value={d.id} />
                    <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                      Delete
                    </button>
                  </form>
                </div>
              </details>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-faint">Nothing here.</li>}
      </ul>

      {(status === "open" || status === "all") && openAudits.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-bold text-ink">Audit reports to deliver ({openAudits.length})</h2>
          <ul className="mt-2 divide-y divide-border-soft rounded-xl border border-border bg-surface">
            {openAudits.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <Link href={`/admin/audits/${a.id}`} className="font-semibold text-ink hover:text-accent">
                  {a.team_name || a.name}
                </Link>
                <span className="text-xs text-ink-faint">Requested {shortDay(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
