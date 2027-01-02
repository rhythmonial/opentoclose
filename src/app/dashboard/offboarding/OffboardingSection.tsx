import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ClientPicker } from "@/components/ClientPicker";
import { ValueDetails } from "@/components/ValueDetails";
import { clientDirectory, parsePeople } from "@/lib/clientDirectory";
import { easternYmd } from "@/lib/audits";
import { cannedValues, fillCanned } from "@/lib/cannedFill";
import { SendEmailButton } from "@/components/SendEmailButton";
import { connectedEmails } from "@/lib/emailRecipients";
import { DeliverableDate, DeliverableTitle } from "./DeliverableHeader";
import { OffboardingNote } from "./OffboardingNote";
import { todayISO } from "@/lib/staff";
import { OFFBOARDING_STEPS } from "@/lib/clientService";
import {
  addOffboardingNote,
  cancelOffboarding,
  completeOffboarding,
  startOffboarding,
  toggleOffboardingStep,
} from "../client-service/actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
// Every setup's deliverable.
const DELIVERABLE = "OTC Setup Project";
const mmdd = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}`;
// The checklist steps with a canned email (HQ > Emails) and their button.
const STEP_EMAIL: Record<string, { key: string; label: string }> = {
  hours_report: { key: "offboarding_hours", label: "Send" },
  feedback: { key: "auto_feedback_request", label: "Ask" },
  farewell: { key: "offboarding_thanks", label: "Send" },
};

// Setups > Deliverables: wrapping up a client. Starting adds their
// deliverable; each deliverable's tile opens to the offboarding checklist,
// notes and how it ended. Clients whose hours are used up are suggested.
// Completing marks the account Completed (it moves to Setups > Finished).
// With accountId (a client's page), just that client's: the checklist
// open, or a form to start.
export async function OffboardingSection({ openId, accountId }: { openId?: string; accountId?: string }) {
  const db = createAdminClient();
  const [{ data: accounts }, { data: rows }, { data: members }, { data: log }, { data: deliverables }, { data: notes }] = await Promise.all([
    db.from("client_accounts").select("id, name, status, hours_purchased, comped, outcome").order("name"),
    db.from("client_offboarding").select("*").order("started_at", { ascending: false }),
    db.from("profiles").select("id, client_account_id").not("client_account_id", "is", null),
    db.from("hours_log").select("client_id, hours"),
    db.from("client_deliverables").select("id, title, due_date, client_account_id"),
    db.from("client_offboarding_notes").select("*").order("created_at"),
  ]);
  const { data: canned } = await db.from("canned_emails").select("key, subject, body, font").in("key", Object.values(STEP_EMAIL).map((e) => e.key));
  const cannedBy = new Map((canned ?? []).map((c) => [c.key!, c]));
  const account = new Map((accounts ?? []).map((a) => [a.id, a]));
  const deliverable = new Map((deliverables ?? []).map((d) => [d.id, d]));
  const accountOf = new Map((members ?? []).map((m) => [m.id, m.client_account_id!]));
  const used = new Map<string, number>();
  for (const h of log ?? []) {
    const a = accountOf.get(h.client_id);
    if (a) used.set(a, (used.get(a) ?? 0) + Number(h.hours));
  }
  const inProgress = (rows ?? []).filter(
    (r) => !r.completed_at && account.get(r.client_account_id) && (!accountId || r.client_account_id === accountId),
  );
  const done = (rows ?? []).filter((r) => r.completed_at).slice(0, 20);
  const offboarding = new Set((rows ?? []).map((r) => r.client_account_id));
  const active = (accounts ?? []).filter((a) => (a.status === "active" || a.status === "paused") && !offboarding.has(a.id));
  const activeIds = new Set(active.map((a) => a.id));
  const pickable = (await clientDirectory()).filter((a) => activeIds.has(a.id));
  const ready = active.filter((a) => !a.comped && Number(a.hours_purchased) > 0 && (used.get(a.id) ?? 0) >= Number(a.hours_purchased));
  const today = todayISO();
  // Everyone on each offboarding, and their connections to copy.
  const peopleOf = new Map(inProgress.map((r) => [r.client_account_id, parsePeople(r.people).filter((p) => p.email)]));
  const connected = await connectedEmails(db, [...peopleOf.values()].flat().map((p) => p.email));
  const emailFor = (accountId: string, stepKey: string) => {
    const e = STEP_EMAIL[stepKey];
    const c = e && cannedBy.get(e.key);
    const a = account.get(accountId);
    if (!c || !a) return null;
    const people = peopleOf.get(accountId) ?? [];
    const to = people.map((p) => p.email.toLowerCase());
    const cc = [...new Set(to.flatMap((t) => connected.get(t) ?? []))].filter((x) => !to.includes(x));
    const values = cannedValues({
      name: people[0]?.name,
      email: people[0]?.email,
      team: a.name,
      hours_used: `${(used.get(accountId) ?? 0).toFixed(1)} hours`,
      hours_purchased: `${Number(a.hours_purchased).toFixed(1)} hours`,
    });
    return { label: e.label, to, cc, subject: fillCanned(c.subject, values), body: fillCanned(c.body, values), font: c.font };
  };

  // A client's checklist, notes, note log, how it ended and Complete.
  const checklist = (a: { id: string; outcome: string | null }, steps: Record<string, string>) => (
    <>
                <ul className="flex flex-col gap-1.5">
                  {OFFBOARDING_STEPS.map((s) => (
                    <li key={s.key}>
                      <form action={toggleOffboardingStep} className="flex items-center gap-2">
                        <input type="hidden" name="client_account_id" value={a.id} />
                        <input type="hidden" name="step" value={s.key} />
                        <button
                          type="submit"
                          aria-label={steps[s.key] ? `Undo: ${s.label}` : `Done: ${s.label}`}
                          className={`flex h-5 w-5 items-center justify-center rounded-md border text-[11px] font-bold ${
                            steps[s.key] ? "border-success bg-success text-white" : "border-border bg-bg text-transparent hover:border-accent"
                          }`}
                        >
                          &#10003;
                        </button>
                        <span className={`text-sm ${steps[s.key] ? "text-ink-faint line-through" : "text-ink"}`}>{s.label}</span>
                        <span className="ml-auto flex items-center gap-1.5">
                        {(() => {
                          const email = emailFor(a.id, s.key);
                          return email ? (
                            <SendEmailButton
                              to={email.to}
                              cc={email.cc}
                              subject={email.subject}
                              body={email.body}
                              font={email.font}
                              title={`${email.label}: ${s.label}`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-accent hover:bg-accent/10"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="M22 2 11 13" />
                                <path d="M22 2 15 22l-4-9-9-4Z" />
                              </svg>
                            </SendEmailButton>
                          ) : null;
                        })()}
                        {steps[s.key] && <span className="text-xs text-ink-faint">{mmdd(easternYmd(steps[s.key]))}</span>}
                        </span>
                      </form>
                    </li>
                  ))}
                </ul>

                <form action={addOffboardingNote} className="mt-4 flex flex-col gap-1.5">
                  <input type="hidden" name="client_account_id" value={a.id} />
                  <textarea name="body" required rows={2} placeholder="Add a note" className={INPUT} />
                  <div>
                    <button type="submit" className="rounded-lg border border-border px-3 py-1 text-xs font-semibold text-ink-soft hover:text-ink">
                      Save note
                    </button>
                  </div>
                </form>
                {(notes ?? [])
                  .filter((n) => n.client_account_id === a.id)
                  .map((n) => (
                    <OffboardingNote key={n.id} id={n.id} body={n.body} date={mmdd(easternYmd(n.created_at))} />
                  ))}

                <form action={completeOffboarding} className="mt-4 flex flex-col gap-2 border-t border-border-soft pt-3">
                  <input type="hidden" name="client_account_id" value={a.id} />
                  <textarea name="outcome" defaultValue={a.outcome ?? ""} rows={2} placeholder="How it ended (optional)" className={INPUT} />
                  <div className="flex items-center justify-end gap-4">
                    <button type="submit" formAction={cancelOffboarding} formNoValidate className="text-xs font-semibold text-ink-soft hover:text-danger">
                      Cancel offboarding
                    </button>
                    <button type="submit" className="rounded-lg bg-success px-4 py-1.5 text-sm font-semibold text-white">
                      Complete
                    </button>
                  </div>
                </form>
    </>
  );

  if (accountId) {
    const a = account.get(accountId);
    if (!a) return null;
    const r = inProgress[0];
    if (r) {
      const d = r.deliverable_id ? deliverable.get(r.deliverable_id) : undefined;
      return (
        <div>
          {d && (
            <p className="mb-2 text-xs text-ink-soft">
              Deliverable: <span className="font-semibold text-ink">{d.title}</span>
              {d.due_date && ` \u00b7 ${d.due_date.slice(5, 7)}/${d.due_date.slice(8, 10)}/${d.due_date.slice(0, 4)}`}
            </p>
          )}
          {checklist(a, (r.steps as Record<string, string>) ?? {})}
        </div>
      );
    }
    const finished = (rows ?? []).find((x) => x.client_account_id === accountId && x.completed_at);
    if (finished?.completed_at) {
      const ymd = easternYmd(finished.completed_at);
      return (
        <p className="text-sm text-ink-soft">
          Completed {`${mmdd(ymd)}/${ymd.slice(0, 4)}`}
          {a.outcome && <span className="mt-0.5 block text-xs text-ink-faint">{a.outcome}</span>}
        </p>
      );
    }
    const people = (await clientDirectory()).find((x) => x.id === accountId)?.people ?? [];
    return (
      <form action={startOffboarding} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="client_account_id" value={accountId} />
        <input type="hidden" name="people" value={JSON.stringify(people)} />
        <input type="hidden" name="title" value={DELIVERABLE} />
        <input name="due_date" type="date" defaultValue={today} className="rounded-lg border border-border bg-bg px-2.5 py-1 text-sm text-ink" aria-label="Deliverable date" />
        <button type="submit" className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white">
          Offboard
        </button>
      </form>
    );
  }

  return (
    <div>
      <form action={startOffboarding} className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="min-w-[220px] flex-1">
          <ClientPicker accounts={pickable} required />
        </div>
        <input type="hidden" name="title" value={DELIVERABLE} />
        <input name="due_date" type="date" defaultValue={today} className="rounded-lg border border-border bg-bg px-2.5 py-1 text-sm text-ink" aria-label="Deliverable date" />
        <button type="submit" className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white">
          Offboard
        </button>
      </form>

      {ready.length > 0 && (
        <section className="mt-5 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3">
          <h2 className="text-sm font-bold text-navy">Hours used up ({ready.length})</h2>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {ready.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Link href={`/dashboard/clients/${a.id}`} className="font-semibold text-ink hover:text-accent">
                  {a.name}
                </Link>
                <span className="text-xs text-ink-soft">
                  {(used.get(a.id) ?? 0).toFixed(1)} of {Number(a.hours_purchased).toFixed(1)} hours used
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-ink-soft">Pick them above with their deliverable to start.</p>
        </section>
      )}

      <section className="mt-6 flex flex-col gap-3">
        {inProgress.map((r) => {
          const a = account.get(r.client_account_id)!;
          const d = r.deliverable_id ? deliverable.get(r.deliverable_id) : undefined;
          const steps = (r.steps as Record<string, string>) ?? {};
          const count = OFFBOARDING_STEPS.filter((s) => steps[s.key]).length;
          const late = d?.due_date && d.due_date < today;
          return (
            <ValueDetails
              key={r.client_account_id}
              id={`off-${a.id}`}
              param="client"
              value={a.id}
              defaultOpen={openId === a.id}
              className="group scroll-mt-24 rounded-xl border border-border bg-surface"
              summaryClassName="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden"
              summary={
                <>
                <DeliverableTitle id={d?.id ?? null} title={d?.title ?? "Offboarding"} company={a.name} />
                <DeliverableDate id={d?.id ?? null} date={d?.due_date ?? null} late={Boolean(late)} />
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                    count === OFFBOARDING_STEPS.length ? "bg-success-soft text-success" : "bg-border-soft text-ink-soft"
                  }`}
                  title="Checklist steps done"
                >
                  {count}/{OFFBOARDING_STEPS.length}
                </span>
                </>
              }
            >

              <div className="border-t border-border-soft px-4 py-3">{checklist(a, steps)}</div>
            </ValueDetails>
          );
        })}
        {inProgress.length === 0 && <p className="text-sm text-ink-faint">No one is being offboarded right now.</p>}
      </section>

      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-bold text-ink">Recently completed</h2>
          <ul className="mt-2 divide-y divide-border-soft rounded-xl border border-border bg-surface">
            {done.map((r) => (
              <li key={r.client_account_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <Link href={`/dashboard/clients/${r.client_account_id}`} className="font-semibold text-ink hover:text-accent">
                    {(r.deliverable_id && deliverable.get(r.deliverable_id)?.title) || account.get(r.client_account_id)?.name || "Client"}
                  </Link>
                  <span className="block text-xs text-ink-faint">{account.get(r.client_account_id)?.name}</span>
                </span>
                <span className="text-xs text-ink-faint">Completed {r.completed_at ? mmdd(easternYmd(r.completed_at)) : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
