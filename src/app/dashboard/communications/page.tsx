import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ClientPicker } from "@/components/ClientPicker";
import { clientDirectory, parsePeople } from "@/lib/clientDirectory";
import { requireStaffPage, shortDay, TZ } from "@/lib/staff";
import { COMM_CHANNELS } from "@/lib/clientService";
import { deleteCommunication, logCommunication } from "../client-service/actions";

export const metadata: Metadata = { title: "Client Communications | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";

type Item = {
  key: string;
  at: string;
  accountId: string;
  kind: string;
  direction: "in" | "out";
  title: string;
  body: string;
  people?: string;
  logId?: string;
};

// Clients > Communications: everything said with each client, newest first:
// what you log (emails, calls, meetings, texts, notes), their questions and
// their set-up requests. Pick a client to see only theirs (?client=).
export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const db = createAdminClient();
  const { data: accounts } = await db.from("client_accounts").select("id, name, status").order("name");
  const client = (accounts ?? []).find((a) => a.id === sp.client)?.id ?? "";
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));

  const { data: members } = await db.from("profiles").select("id, client_account_id, name, first_name, email").not("client_account_id", "is", null);
  const memberAccount = new Map((members ?? []).map((m) => [m.id, m.client_account_id!]));
  const memberName = new Map((members ?? []).map((m) => [m.id, m.name || m.first_name || m.email || "Client"]));
  const memberIds = (members ?? []).filter((m) => !client || m.client_account_id === client).map((m) => m.id);

  const logs = client
    ? db.from("client_communications").select("*").eq("client_account_id", client)
    : db.from("client_communications").select("*");
  const [{ data: logged }, { data: tickets }, { data: requests }, { data: steps }] = await Promise.all([
    logs.order("occurred_at", { ascending: false }).limit(300),
    memberIds.length
      ? db.from("support_tickets").select("id, client_id, subject, status, created_at").in("client_id", memberIds).order("created_at", { ascending: false }).limit(300)
      : Promise.resolve({ data: [] as { id: string; client_id: string; subject: string; status: string; created_at: string }[] }),
    (client
      ? db.from("setup_requests").select("id, client_account_id, step_id, created_at, done_at").eq("client_account_id", client)
      : db.from("setup_requests").select("id, client_account_id, step_id, created_at, done_at")
    )
      .order("created_at", { ascending: false })
      .limit(300),
    db.from("setup_steps").select("id, title"),
  ]);
  const stepTitle = new Map((steps ?? []).map((s) => [s.id, s.title]));

  const items: Item[] = [
    ...(logged ?? []).map((l) => ({
      key: `l-${l.id}`,
      at: l.occurred_at,
      accountId: l.client_account_id,
      kind: COMM_CHANNELS[l.channel] ?? "Note",
      direction: l.direction === "in" ? ("in" as const) : ("out" as const),
      title: l.subject || COMM_CHANNELS[l.channel] || "Note",
      body: l.body,
      people: parsePeople(l.people).map((p) => p.name).join(", "),
      logId: l.id,
    })),
    ...(tickets ?? [])
      .filter((t) => memberAccount.get(t.client_id))
      .map((t) => ({
        key: `t-${t.id}`,
        at: t.created_at,
        accountId: memberAccount.get(t.client_id)!,
        kind: "Question",
        direction: "in" as const,
        title: t.subject || "A question",
        body: `From ${memberName.get(t.client_id)} · ${t.status === "open" ? "waiting on us" : t.status}`,
      })),
    ...(requests ?? []).map((r) => ({
      key: `r-${r.id}`,
      at: r.created_at,
      accountId: r.client_account_id,
      kind: "Set up request",
      direction: "in" as const,
      title: `Set up: ${stepTitle.get(r.step_id) ?? "a lesson"}`,
      body: r.done_at ? `Done ${shortDay(r.done_at)}` : "Waiting on us",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const nowLocal = new Date(new Date().toLocaleString("en-US", { timeZone: TZ })).toISOString().slice(0, 16);
  const pickable = (await clientDirectory()).filter((a) => a.status !== "churned");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Client Communications</h1>
      <form action="/dashboard/communications" className="mt-4 flex items-center gap-2">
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

      <details className="mt-4 rounded-xl border border-border bg-surface" open={Boolean(client)}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">Log an email, call, meeting or note</summary>
        <form action={logCommunication} className="grid grid-cols-1 gap-2 border-t border-border-soft p-4 sm:grid-cols-2">
          <div className="min-w-[240px] flex-1">
            <ClientPicker accounts={pickable} required defaultAccountId={client || null} />
          </div>
          <div className="flex gap-2">
            <select name="channel" defaultValue="email" className={`${INPUT} flex-1`}>
              {Object.entries(COMM_CHANNELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select name="direction" defaultValue="out" className={`${INPUT} flex-1`}>
              <option value="out">From us</option>
              <option value="in">From them</option>
            </select>
          </div>
          <input name="subject" placeholder="Subject or summary" className={INPUT} />
          <input type="datetime-local" name="occurred_at" defaultValue={nowLocal} className={INPUT} aria-label="When" />
          <textarea name="body" rows={3} placeholder="Details" className={`${INPUT} sm:col-span-2`} />
          <div className="sm:col-span-2">
            <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              Save
            </button>
          </div>
        </form>
      </details>

      <ul className="mt-5 flex flex-col gap-2">
        {items.map((it) => (
          <li key={it.key} className="rounded-xl border border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-px font-semibold ${
                  it.direction === "in" ? "bg-gold/15 text-navy" : "bg-accent-soft text-accent"
                }`}
              >
                {it.kind} · {it.direction === "in" ? "from them" : "from us"}
              </span>
              {!client && (
                <Link href={`/dashboard/communications?client=${it.accountId}`} className="font-semibold text-ink hover:text-accent">
                  {accountName.get(it.accountId) ?? "Client"}
                </Link>
              )}
              <span className="ml-auto text-ink-faint">{when(it.at)}</span>
            </div>
            <div className="mt-1 text-sm font-semibold text-ink">{it.title}</div>
            {it.people && <div className="mt-0.5 text-xs text-ink-faint">With {it.people}</div>}
            {it.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink-soft">{it.body}</p>}
            <div className="mt-1 flex items-center gap-3 text-xs">
              <Link href={`/dashboard/clients/${it.accountId}`} className="text-accent hover:underline">
                Open client
              </Link>
              {it.logId && (
                <form action={deleteCommunication}>
                  <input type="hidden" name="id" value={it.logId} />
                  <button type="submit" className="text-ink-faint hover:text-danger">
                    Delete
                  </button>
                </form>
              )}
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-ink-faint">Nothing yet.</li>}
      </ul>
    </main>
  );
}
