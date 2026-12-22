import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanReport } from "@/lib/auditReport";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { reportTodos, type ReportTodoStep } from "@/lib/reportChecklist";

// The audit report items that belong to a lesson: those whose report
// section is tied to the lesson's section (or its pillar).
export function lessonReportKeys(
  lesson: { phase: string | null; section: string },
  report: ReportTodoStep[],
): string[] {
  const same = (a: string | null | undefined, b: string | null | undefined) =>
    (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  return report.flatMap((step) =>
    step.sections
      .filter((sec) => sec.target && (sec.target.section ? same(sec.target.section, lesson.section) : same(sec.target.pillar, lesson.phase)))
      .flatMap((sec) => sec.todos.map((t) => t.key)),
  );
}

// An existing setup's lessons follow their report items: complete when
// every item on the plan is checked, in progress when some are, not started
// when none are. Lessons without report items are left alone.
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
      db.from("client_setup_checks").select("checked, skipped").eq("client_account_id", accountId).eq("step_key", "report_checklist").maybeSingle(),
      db.from("profiles").select("id").eq("client_account_id", accountId).eq("role", "client_owner").limit(1).maybeSingle(),
    ]);
    if (account?.setup_path !== "existing" || !audit || !owner) return;
    const [report, { data: lessons }, { data: statuses }] = await Promise.all([
      loadAuditChecklist().then((c) => reportTodos(cleanReport(audit.report).checklist, c)),
      db.from("setup_steps").select("id, phase, section").eq("path", "existing"),
      db.from("client_step_status").select("step_id, status").eq("client_id", owner.id),
    ]);
    const checked = new Set(checks?.checked ?? []);
    const skipped = new Set(checks?.skipped ?? []);
    const current = new Map((statuses ?? []).map((s) => [s.step_id, s.status]));
    const now = new Date().toISOString();
    const rows = (lessons ?? []).flatMap((l) => {
      const keys = lessonReportKeys(l, report).filter((k) => !skipped.has(k));
      if (keys.length === 0) return [];
      const done = keys.filter((k) => checked.has(k)).length;
      const status = (done === keys.length ? "approved" : done > 0 ? "in_progress" : "not_started") as "approved" | "in_progress" | "not_started";
      return (current.get(l.id) ?? "not_started") === status ? [] : [{ client_id: owner.id, step_id: l.id, status, updated_at: now }];
    });
    if (rows.length) await db.from("client_step_status").upsert(rows, { onConflict: "client_id,step_id" });
  } catch (err) {
    console.error(`Couldn't update lesson statuses for ${accountId}:`, err);
  }
}
