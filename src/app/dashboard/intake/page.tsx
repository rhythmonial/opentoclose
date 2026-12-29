import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage, shortDay } from "@/lib/staff";
import { parseFields } from "@/lib/clientService";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";
import { deleteIntakeForm } from "../client-service/actions";
import { IntakeFormEditor } from "./IntakeFormEditor";
import { NewFormButton } from "./NewFormButton";

export const metadata: Metadata = { title: "Intake Forms | OTC Setup with Josie" };

const answerText = (v: unknown) => (v === true ? "Yes" : v === false ? "No" : typeof v === "string" && v.trim() ? v : "\u2014");

// Clients > Intake Forms: the forms clients fill in on their setup page
// (build and edit them here), what each client answered, and the Setup
// Initiation forms existing setups have sent. One form is open at a time
// (?form=).
export default async function IntakePage({ searchParams }: { searchParams: Promise<{ form?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const db = createAdminClient();
  const [{ data: forms }, { data: responses }, { data: accounts }, { data: initiations }] = await Promise.all([
    db.from("intake_forms").select("*").order("created_at"),
    db.from("intake_responses").select("*").order("submitted_at", { ascending: false }),
    db.from("client_accounts").select("id, name"),
    db.from("client_setup_checks").select("client_account_id, notes, checked, skipped").eq("step_key", INITIATION_STEP_KEY),
  ]);
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const open = (forms ?? []).find((f) => f.id === sp.form) ?? null;
  const sentInitiations = (initiations ?? [])
    .map((c) => ({ ...c, sentAt: (c.notes as { submitted_at?: string } | null)?.submitted_at ?? null }))
    .filter((c) => c.sentAt)
    .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));

  if (open) {
    const fields = parseFields(open.fields);
    const answers = (responses ?? []).filter((r) => r.form_id === open.id);
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <Link href="/dashboard/intake" className="text-sm font-medium text-accent">
          &larr; All intake forms
        </Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-navy">{open.title}</h1>
        <div className="mt-4">
          <IntakeFormEditor
            key={open.updated_at}
            form={{ id: open.id, title: open.title, description: open.description, active: open.active, fields }}
          />
        </div>
        <section className="mt-6">
          <h2 className="text-sm font-bold text-ink">Answers ({answers.length})</h2>
          {answers.length === 0 ? (
            <p className="mt-2 text-sm text-ink-faint">No one has filled it in yet.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              {answers.map((r) => {
                const a = (r.answers as Record<string, unknown>) ?? {};
                return (
                  <details key={r.id} className="rounded-xl border border-border bg-surface">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-sm">
                      <span className="font-semibold text-ink">{accountName.get(r.client_account_id) ?? "Client"}</span>
                      <span className="ml-auto text-xs text-ink-faint">Sent {shortDay(r.submitted_at)}</span>
                    </summary>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 border-t border-border-soft px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                      {fields.map((f) => (
                        <div key={f.id} className="contents">
                          <dt className="text-xs font-semibold text-ink-soft">{f.label}</dt>
                          <dd className="whitespace-pre-wrap text-sm text-ink">{answerText(a[f.id])}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                );
              })}
            </div>
          )}
        </section>
        <form action={deleteIntakeForm} className="mt-8 border-t border-border-soft pt-4">
          <input type="hidden" name="id" value={open.id} />
          <button type="submit" className="text-xs font-semibold text-danger hover:underline">
            Delete this form and its answers
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-navy">Intake Forms</h1>
        <NewFormButton />
      </div>
      <p className="mt-1 text-sm text-ink-soft">Forms clients fill in on their setup page. Turn one on to show it to clients.</p>

      <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">
        {(forms ?? []).map((f) => {
          const count = (responses ?? []).filter((r) => r.form_id === f.id).length;
          return (
            <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link href={`/dashboard/intake?form=${f.id}`} className="font-semibold text-ink hover:text-accent">
                {f.title}
              </Link>
              <span
                className={`rounded-full px-2 py-px text-xs font-semibold ${f.active ? "bg-success-soft text-success" : "bg-bg text-ink-faint"}`}
              >
                {f.active ? "On" : "Off"}
              </span>
              <span className="text-xs text-ink-faint">
                {parseFields(f.fields).length} question{parseFields(f.fields).length === 1 ? "" : "s"}
              </span>
              <Link href={`/dashboard/intake?form=${f.id}`} className="ml-auto text-xs font-semibold text-accent hover:underline">
                {count} answer{count === 1 ? "" : "s"}
              </Link>
            </li>
          );
        })}
        {(forms ?? []).length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-faint">No intake forms yet.</li>}
      </ul>

      <section className="mt-8">
        <h2 className="text-sm font-bold text-ink">Setup Initiation (existing setups)</h2>
        <p className="mt-0.5 text-xs text-ink-faint">Each client&rsquo;s form is built from their audit. Edit its items in Content &gt; Production.</p>
        <ul className="mt-2 divide-y divide-border-soft rounded-xl border border-border bg-surface">
          {sentInitiations.map((c) => (
            <li key={c.client_account_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
              <Link href={`/portal/initiation?as=${c.client_account_id}`} className="font-semibold text-ink hover:text-accent">
                {accountName.get(c.client_account_id) ?? "Client"}
              </Link>
              <span className="text-xs text-ink-soft">
                {c.checked?.length ?? 0} go ahead · {c.skipped?.length ?? 0} to discuss
              </span>
              <span className="ml-auto text-xs text-ink-faint">Sent {shortDay(c.sentAt)}</span>
            </li>
          ))}
          {sentInitiations.length === 0 && <li className="px-4 py-4 text-center text-sm text-ink-faint">None sent yet.</li>}
        </ul>
      </section>
    </main>
  );
}
