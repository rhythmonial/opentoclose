import { createAdminClient } from "@/lib/supabase/admin";
import { cleanReport } from "@/lib/auditReport";
import { reportTodos, targetDone, targetName } from "@/lib/reportChecklist";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { ReportTodoItem } from "./ReportTodoItem";
import { loadSetupLesson, SetupShell } from "../_setup/shell";

const STEP_KEY = "report_checklist";

// Report Checklist: the to-dos from their audit report, ticked off by hand
// or by themselves once the matching part of their setup is complete.
export default async function ReportChecklistPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const lesson = await loadSetupLesson(STEP_KEY, client);
  const { accountId, isStaff } = lesson;

  let content: React.ReactNode = null;
  if (accountId) {
    // The audit and progress are read with the admin client: the account
    // here is the signed-in client's own, or one staff picked.
    const db = createAdminClient();
    const [{ data: audit }, { data: checks }, { data: lessons }, { data: owner }] = await Promise.all([
      db
        .from("audit_requests")
        .select("id, report, report_completed_at")
        .eq("client_account_id", accountId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db.from("client_setup_checks").select("checked, skipped, notes").eq("client_account_id", accountId).eq("step_key", STEP_KEY).maybeSingle(),
      db.from("setup_steps").select("id, phase, section, is_published").eq("path", "existing"),
      db.from("profiles").select("id").eq("client_account_id", accountId).eq("role", "client_owner").limit(1).maybeSingle(),
    ]);
    const { data: statuses } = owner
      ? await db.from("client_step_status").select("step_id, status").eq("client_id", owner.id)
      : { data: [] };
    const approved = new Set((statuses ?? []).filter((s) => s.status === "approved").map((s) => s.step_id));
    const ticked = new Set(checks?.checked ?? []);
    const skipped = new Set(checks?.skipped ?? []);
    const notes = (checks?.notes ?? {}) as Record<string, string>;
    const steps = audit ? reportTodos(cleanReport(audit.report).checklist, await loadAuditChecklist()) : [];

    let total = 0;
    let done = 0;
    for (const step of steps)
      for (const sec of step.sections) {
        const auto = targetDone(sec.target, lessons ?? [], approved);
        for (const t of sec.todos) {
          // Struck off the plan: not counted.
          if (skipped.has(t.key)) continue;
          total++;
          if (auto || ticked.has(t.key)) done++;
        }
      }

    content = !audit ? (
      <p className="rounded-xl border border-border bg-surface p-6 text-sm text-ink-soft">
        {isStaff ? "This client has no audit linked to their account yet." : "Your audit report isn't linked to your account yet."}
      </p>
    ) : steps.length === 0 ? (
      <p className="rounded-xl border border-border bg-surface p-6 text-sm text-ink-soft">
        {audit.report_completed_at ? "The audit report has no to-dos." : "The audit report isn't finished yet."}
      </p>
    ) : (
      <div className="flex flex-col gap-5">
        <div className="rounded-xl border border-border bg-surface px-5 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-bold text-ink">
              {done} of {total} done
            </span>
            <a href={`/audit/report/${audit.id}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent hover:underline">
              Open the full report
            </a>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-border-soft">
            <div className="h-full rounded-full bg-success" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
          </div>
          <p className="mt-2 text-xs text-ink-faint">
            Each to-do ticks itself when the lessons for it are complete. You can also tick one off by hand. Struck-through items aren&rsquo;t part of the plan and don&rsquo;t count.
          </p>
        </div>

        {steps.map((step) => (
          <section key={step.key} className="rounded-xl border border-border bg-surface">
            <h2 className="border-b border-border-soft px-5 py-3 font-display text-base font-bold text-ink">{step.title}</h2>
            <div className="flex flex-col divide-y divide-border-soft">
              {step.sections.map((sec, i) => {
                const auto = targetDone(sec.target, lessons ?? [], approved);
                const heading = [sec.group, sec.title].filter(Boolean).join(" \u203a ");
                return (
                  <div key={`${sec.title}-${i}`} className="px-5 py-3">
                    {heading && heading !== step.title && (
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">{heading}</h3>
                    )}
                    <ul className="flex flex-col gap-3">
                      {sec.todos.map((t) => (
                        <ReportTodoItem
                          key={t.key}
                          accountId={accountId}
                          isStaff={isStaff}
                          todo={t}
                          autoDone={auto ? targetName(sec.target) : null}
                          initialChecked={ticked.has(t.key)}
                          initialSkipped={skipped.has(t.key)}
                          initialNote={notes[t.key] ?? ""}
                        />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <SetupShell
      lesson={lesson}
      fallbackTitle="Report Checklist"
      blurb="Everything your audit found to fix, add and improve, as a checklist. It updates as your setup gets done."
    >
      {content}
    </SetupShell>
  );
}
