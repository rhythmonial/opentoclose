import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage, shortDay } from "@/lib/staff";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";
import { setOnboarded } from "../client-service/actions";

export const metadata: Metadata = { title: "Client Onboarding | OTC Setup with Josie" };

type Step = { label: string; done: boolean; detail?: string };
const COLUMNS = ["Paid", "Owner signed up", "Initiation", "Contracts"];

// Clients > Onboarding: where each active client is in getting started:
// paid, the owner signed up, their initiation (Setup Initiation for existing
// setups, the setup questionnaire for new ones), contract documents, then
// Done when you mark it. Done clients are under "Show done" (?show=done).
export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireStaffPage();
  const showDone = (await searchParams).show === "done";
  const db = createAdminClient();
  const { data: accounts } = await db
    .from("client_accounts")
    .select("id, name, setup_path, unassigned, hours_purchased, comped, created_at, status, onboarded_at")
    .in("status", ["active", "paused"])
    .order("created_at", { ascending: false });
  const ids = (accounts ?? []).map((a) => a.id);
  const none = { data: [] as never[] };
  const [{ data: people }, { data: docs }, { data: checks }, { data: subs }] = ids.length
    ? await Promise.all([
        db.from("profiles").select("id, client_account_id, role, first_login_at").in("client_account_id", ids),
        db.from("contract_documents").select("client_account_id").in("client_account_id", ids),
        db.from("client_setup_checks").select("client_account_id, notes").eq("step_key", INITIATION_STEP_KEY).in("client_account_id", ids),
        db.from("subscriptions").select("client_account_id, status").in("client_account_id", ids),
      ])
    : [none, none, none, none];
  const memberIds = (people ?? []).map((p) => p.id);
  const { data: questionnaires } = memberIds.length
    ? await db.from("setup_initiation").select("client_id, created_at").in("client_id", memberIds)
    : { data: [] as { client_id: string; created_at: string }[] };
  const accountOf = new Map((people ?? []).map((p) => [p.id, p.client_account_id!]));
  const newInitiation = new Map<string, string>();
  for (const q of questionnaires ?? []) {
    const acct = accountOf.get(q.client_id);
    if (acct && (!newInitiation.get(acct) || q.created_at < newInitiation.get(acct)!)) newInitiation.set(acct, q.created_at);
  }

  // An owner who hasn't a first-login date yet may still have signed in.
  const owners = new Map((people ?? []).filter((p) => p.role === "client_owner").map((p) => [p.client_account_id!, p]));
  const signedIn = new Map<string, string | null>();
  await Promise.all(
    [...owners.values()].map(async (o) => {
      if (o.first_login_at) return signedIn.set(o.id, o.first_login_at);
      const { data } = await db.auth.admin.getUserById(o.id);
      signedIn.set(o.id, data.user?.last_sign_in_at ?? null);
    }),
  );

  const all = (accounts ?? []).map((a) => {
    const owner = owners.get(a.id);
    const docCount = (docs ?? []).filter((d) => d.client_account_id === a.id).length;
    const check = (checks ?? []).find((c) => c.client_account_id === a.id);
    const initiationAt =
      a.setup_path === "existing" ? ((check?.notes as { submitted_at?: string } | null)?.submitted_at ?? null) : (newInitiation.get(a.id) ?? null);
    const paid = a.comped || Number(a.hours_purchased) > 0 || (subs ?? []).some((s) => s.client_account_id === a.id && s.status === "active");
    const ownerAt = owner ? signedIn.get(owner.id) : null;
    const steps: Step[] = [
      { label: "Paid", done: paid, detail: a.comped ? "Comped" : undefined },
      { label: "Owner signed up", done: Boolean(ownerAt), detail: ownerAt ? shortDay(ownerAt) : owner ? "Not yet" : "No owner" },
      {
        label: "Initiation",
        done: Boolean(initiationAt),
        detail: initiationAt ? `Sent ${shortDay(initiationAt)}` : a.setup_path === "existing" ? "Setup Initiation not sent" : "Not sent",
      },
      { label: "Contracts", done: docCount > 0, detail: docCount ? `${docCount} uploaded` : "None yet" },
    ];
    return { a, steps, done: steps.filter((s) => s.done).length };
  });
  const doneRows = all.filter((r) => r.a.onboarded_at).sort((x, y) => y.a.onboarded_at!.localeCompare(x.a.onboarded_at!));
  const rows = (showDone ? doneRows : all.filter((r) => !r.a.onboarded_at)).sort((x, y) => (showDone ? 0 : x.done - y.done));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Client Onboarding</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-soft">
          {showDone ? "Clients you marked done." : "Where each active client is in getting started. Least far along first."}
        </p>
        <Link href={showDone ? "/dashboard/onboarding" : "/dashboard/onboarding?show=done"} className="text-sm font-semibold text-accent hover:underline">
          {showDone ? "Back to in progress" : `Show done (${doneRows.length})`}
        </Link>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Client</th>
              {COLUMNS.map((c) => (
                <th key={c} className="px-3 py-2 font-semibold">
                  {c}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-semibold">Done</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ a, steps, done }) => (
              <tr key={a.id} className="border-b border-border-soft last:border-b-0">
                <td className="px-3 py-2.5">
                  <Link href={`/dashboard/clients/${a.id}`} className="font-medium text-ink hover:text-accent">
                    {a.name}
                  </Link>
                  <div className="text-xs text-ink-faint">
                    {a.unassigned ? "Unassigned" : a.setup_path === "existing" ? "Existing Setup" : "New Setup"} · since {shortDay(a.created_at)}
                  </div>
                </td>
                {steps.map((s, i) => (
                  <td key={COLUMNS[i]} className="px-3 py-2.5">
                    <div className="flex items-start gap-1.5">
                        <span
                          aria-label={s.done ? "Done" : "Not done"}
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            s.done ? "bg-success text-white" : "border border-border bg-bg text-transparent"
                          }`}
                        >
                          {s.done ? "\u2713" : ""}
                        </span>
                        {s.detail && <span className="text-xs text-ink-soft">{s.detail}</span>}
                    </div>
                  </td>
                ))}
                <td className="px-3 py-2.5 text-right">
                  <form action={setOnboarded} className="inline-flex items-center gap-2">
                    <input type="hidden" name="client_account_id" value={a.id} />
                    <input type="hidden" name="done" value={a.onboarded_at ? "0" : "1"} />
                    {!a.onboarded_at && <span className="text-xs text-ink-faint">{done} / 4</span>}
                    <button
                      type="submit"
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        a.onboarded_at ? "border border-border text-ink-soft hover:text-ink" : done === 4 ? "bg-success text-white" : "border border-border text-ink"
                      }`}
                    >
                      {a.onboarded_at ? `Done ${shortDay(a.onboarded_at)} · Undo` : "Mark done"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 2} className="px-3 py-8 text-center text-sm text-ink-faint">
                  {showDone ? "No one marked done yet." : "Everyone is onboarded."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
