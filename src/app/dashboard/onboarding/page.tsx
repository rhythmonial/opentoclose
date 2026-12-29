import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage, shortDay } from "@/lib/staff";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";

export const metadata: Metadata = { title: "Client Onboarding | OTC Setup with Josie" };

type Step = { label: string; done: boolean; detail?: string } | null;

// Clients > Onboarding: where each active client is in getting started:
// paid, the owner signed up, their team, contract documents, Setup
// Initiation (existing setups) and intake forms.
export default async function OnboardingPage() {
  await requireStaffPage();
  const db = createAdminClient();
  const { data: accounts } = await db
    .from("client_accounts")
    .select("id, name, setup_path, unassigned, hours_purchased, comped, created_at, status")
    .in("status", ["active", "paused"])
    .order("created_at", { ascending: false });
  const ids = (accounts ?? []).map((a) => a.id);
  const none = { data: [] as never[] };
  const [{ data: people }, { data: docs }, { data: checks }, { data: forms }, { data: responses }, { data: subs }] = ids.length
    ? await Promise.all([
        db.from("profiles").select("id, client_account_id, role, first_login_at").in("client_account_id", ids),
        db.from("contract_documents").select("client_account_id").in("client_account_id", ids),
        db.from("client_setup_checks").select("client_account_id, notes").eq("step_key", INITIATION_STEP_KEY).in("client_account_id", ids),
        db.from("intake_forms").select("id").eq("active", true),
        db.from("intake_responses").select("client_account_id, form_id").in("client_account_id", ids),
        db.from("subscriptions").select("client_account_id, status").in("client_account_id", ids),
      ])
    : [none, none, none, none, none, none];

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
  const activeForms = new Set((forms ?? []).map((f) => f.id));

  const rows = (accounts ?? []).map((a) => {
    const owner = owners.get(a.id);
    const members = (people ?? []).filter((p) => p.client_account_id === a.id);
    const docCount = (docs ?? []).filter((d) => d.client_account_id === a.id).length;
    const initiation = (checks ?? []).find((c) => c.client_account_id === a.id);
    const sentAt = (initiation?.notes as { submitted_at?: string } | null)?.submitted_at ?? null;
    const formsDone = new Set((responses ?? []).filter((r) => r.client_account_id === a.id && activeForms.has(r.form_id)).map((r) => r.form_id)).size;
    const paid = a.comped || Number(a.hours_purchased) > 0 || (subs ?? []).some((s) => s.client_account_id === a.id && s.status === "active");
    const ownerAt = owner ? signedIn.get(owner.id) : null;
    const steps: Step[] = [
      { label: "Paid", done: paid, detail: a.comped ? "Comped" : undefined },
      { label: "Owner signed up", done: Boolean(ownerAt), detail: ownerAt ? shortDay(ownerAt) : owner ? "Not yet" : "No owner" },
      { label: "Team added", done: members.length > 1, detail: `${members.length} on the account` },
      { label: "Contract docs", done: docCount > 0, detail: docCount ? `${docCount} uploaded` : "None yet" },
      a.setup_path === "existing"
        ? { label: "Setup Initiation", done: Boolean(sentAt), detail: sentAt ? `Sent ${shortDay(sentAt)}` : "Not sent" }
        : null,
      activeForms.size > 0
        ? { label: "Intake forms", done: formsDone >= activeForms.size, detail: `${formsDone} of ${activeForms.size}` }
        : null,
    ];
    const real = steps.filter((s): s is NonNullable<Step> => Boolean(s));
    return { a, steps, done: real.filter((s) => s.done).length, total: real.length };
  });
  rows.sort((x, y) => x.done / x.total - y.done / y.total);
  const columns = ["Paid", "Owner signed up", "Team added", "Contract docs", "Setup Initiation", "Intake forms"];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Client Onboarding</h1>
      <p className="mt-1 text-sm text-ink-soft">Where each active client is in getting started. Least far along first.</p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Client</th>
              {columns.map((c) => (
                <th key={c} className="px-3 py-2 font-semibold">
                  {c}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-semibold">Done</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ a, steps, done, total }) => (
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
                  <td key={columns[i]} className="px-3 py-2.5">
                    {s ? (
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
                    ) : (
                      <span className="text-xs text-ink-faint">&mdash;</span>
                    )}
                  </td>
                ))}
                <td className="px-3 py-2.5 text-right text-xs font-semibold text-ink">
                  {done} / {total}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No active clients.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
