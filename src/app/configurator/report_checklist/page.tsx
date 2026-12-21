import ReactMarkdown from "react-markdown";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanReport } from "@/lib/auditReport";
import { reportTodos, targetDone, targetName } from "@/lib/reportChecklist";
import { SetupCheckbox } from "@/components/SetupChecks";
import { loadSetupLesson, SetupShell } from "../_setup/shell";

const STEP_KEY = "report_checklist";

const prose = `text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 first:[&_p]:mt-0 [&_strong]:font-bold [&_strong]:text-ink
  [&_em]:italic [&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_ul]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5`;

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
      db.from("client_setup_checks").select("checked").eq("client_account_id", accountId).eq("step_key", STEP_KEY).maybeSingle(),
      db.from("setup_steps").select("id, phase, section, is_published").eq("path", "existing"),
      db.from("profiles").select("id").eq("client_account_id", accountId).eq("role", "client_owner").limit(1).maybeSingle(),
    ]);
    const { data: statuses } = owner
      ? await db.from("client_step_status").select("step_id, status").eq("client_id", owner.id)
      : { data: [] };
    const approved = new Set((statuses ?? []).filter((s) => s.status === "approved").map((s) => s.step_id));
    const ticked = new Set(checks?.checked ?? []);
    const steps = audit ? reportTodos(cleanReport(audit.report).checklist) : [];

    let total = 0;
    let done = 0;
    for (const step of steps)
      for (const sec of step.sections) {
        const auto = targetDone(sec.target, lessons ?? [], approved);
        for (const t of sec.todos) {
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
            Each to-do ticks itself when the lessons for it are complete. You can also tick one off by hand.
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
                        <li key={t.key} className="flex gap-2.5">
                          <span className="pt-0.5">
                            {auto ? (
                              <span
                                title={`Done: ${targetName(sec.target)} is complete`}
                                className="flex h-4 w-4 items-center justify-center rounded border border-success bg-success text-[10px] font-bold text-white"
                              >
                                &#10003;
                              </span>
                            ) : (
                              <SetupCheckbox
                                accountId={isStaff ? accountId : null}
                                stepKey={STEP_KEY}
                                checkKey={t.key}
                                initialChecked={ticked.has(t.key)}
                                label={t.label}
                              />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-ink">{t.label}</div>
                            {t.text && (
                              <div className={`mt-0.5 ${prose}`}>
                                <ReactMarkdown>{t.text}</ReactMarkdown>
                              </div>
                            )}
                            {t.list.length > 0 && (
                              <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                                {t.list.map((x) => (
                                  <li key={x}>{x}</li>
                                ))}
                              </ul>
                            )}
                            {auto && <div className="mt-0.5 text-[11px] font-semibold text-success">Done in {targetName(sec.target)}</div>}
                          </div>
                        </li>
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
