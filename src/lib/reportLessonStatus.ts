import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanReport } from "@/lib/auditReport";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { reportTodos, type ReportTodoStep } from "@/lib/reportChecklist";
import { HEALTH_LESSON_KEY, HEALTH_STEP_KEY, healthFields, healthProgress } from "@/lib/healthNumbers";

// The audit report items that belong to a lesson.
export function lessonReportKeys(lessonKey: string, report: ReportTodoStep[]): string[] {
  return report.flatMap((step) => step.sections.filter((sec) => sec.lessonKey === lessonKey).flatMap((sec) => sec.todos.map((t) => t.key)));
}

// An existing setup's lessons follow their report items: complete when
// every item on the plan is checked, in progress when some are, not started
// when none are. Health Analysis also counts its End numbers. Lessons with
// nothing to check are left alone.
export async function syncReportLessonStatus(accountId: string) {
  try {
    const db = createAdminClient();
    const [{ data: account }, { data: audit }, { data: checks }, { data: owner }] = await Promise.all([
      db.from("client_accounts").select("setup_path").eq("id", accountId).single(),
      db
        .from("audit_requests")
        .select("report")
        .eq("client_account_id", accountId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db.from("client_setup_checks").select("step_key, checked, skipped, notes").eq("client_account_id", accountId).in("step_key", ["report_checklist", HEALTH_STEP_KEY]),
      db.from("profiles").select("id").eq("client_account_id", accountId).eq("role", "client_owner").limit(1).maybeSingle(),
    ]);
    if (account?.setup_path !== "existing" || !audit || !owner) return;
    const values = cleanReport(audit.report).checklist;
    const [checklist, { data: lessons }, { data: statuses }] = await Promise.all([
      loadAuditChecklist(),
      db.from("setup_steps").select("id, key").eq("path", "existing"),
      db.from("client_step_status").select("step_id, status").eq("client_id", owner.id),
    ]);
    const report = reportTodos(values, checklist);
    const plan = (checks ?? []).find((c) => c.step_key === "report_checklist");
    const health = healthProgress(
      healthFields(checklist, values),
      ((checks ?? []).find((c) => c.step_key === HEALTH_STEP_KEY)?.notes ?? {}) as Record<string, string>,
    );
    const checked = new Set(plan?.checked ?? []);
    const skipped = new Set(plan?.skipped ?? []);
    const current = new Map((statuses ?? []).map((s) => [s.step_id, s.status]));
    const now = new Date().toISOString();
    const rows = (lessons ?? []).flatMap((l) => {
      const keys = lessonReportKeys(l.key, report).filter((k) => !skipped.has(k));
      const isHealth = l.key === HEALTH_LESSON_KEY;
      const total = keys.length + (isHealth ? health.total : 0);
      if (total === 0) return [];
      const done = keys.filter((k) => checked.has(k)).length + (isHealth ? health.done : 0);
      const started = done > 0 || (isHealth && health.started);
      const status = (done === total ? "approved" : started ? "in_progress" : "not_started") as "approved" | "in_progress" | "not_started";
      return (current.get(l.id) ?? "not_started") === status ? [] : [{ client_id: owner.id, step_id: l.id, status, updated_at: now }];
    });
    if (rows.length) await db.from("client_step_status").upsert(rows, { onConflict: "client_id,step_id" });
  } catch (err) {
    console.error(`Couldn't update lesson statuses for ${accountId}:`, err);
  }
}
