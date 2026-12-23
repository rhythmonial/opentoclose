import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { cleanReport } from "@/lib/auditReport";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { reportTodos, type ReportTodo } from "@/lib/reportChecklist";
import { sampleValues } from "@/lib/sampleAudit";

// Existing setups' Setup Initiation: the pre-launch items from their audit
// (ones we can do without changing how they work), each confirmed or saved
// for discussion at their 1-on-1. Saved in client_setup_checks under
// INITIATION_STEP_KEY: checked = confirmed, skipped = to discuss, notes =
// { submitted_at, submitted_by, assigned_to, assigned_at } (the owner can
// hand it to a team member to fill in).
export const INITIATION_STEP_KEY = "existing_initiation";

export type InitiationAnswer = "confirm" | "deny";
export type Initiation = {
  items: (ReportTodo & { pillar: string })[];
  answers: Record<string, InitiationAnswer>;
  submittedAt: string | null;
  submittedBy: string | null;
  assignedTo: string | null;
};

export type InitiationNotes = {
  submitted_at?: string;
  submitted_by?: string;
  assigned_to?: string;
  assigned_at?: string;
  filled_by_staff?: string;
};

// `accountId` null: a sample (staff previewing the form).
export async function loadInitiation(db: SupabaseClient<Database>, accountId: string | null): Promise<Initiation | null> {
  const checklist = await loadAuditChecklist();
  if (!accountId) {
    const items = reportTodos(sampleValues(checklist), checklist).flatMap((p) =>
      p.sections.flatMap((s) => s.todos.filter((t) => t.noApproval).map((t) => ({ ...t, pillar: p.title }))),
    );
    return { items, answers: {}, submittedAt: null, submittedBy: null, assignedTo: null };
  }
  const [{ data: audit }, { data: rows }] = await Promise.all([
    db
      .from("audit_requests")
      .select("report")
      .eq("client_account_id", accountId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("client_setup_checks")
      .select("step_key, checked, skipped, notes")
      .eq("client_account_id", accountId)
      .in("step_key", ["report_checklist", INITIATION_STEP_KEY]),
  ]);
  if (!audit) return null;
  // Items we struck off their plan aren't asked about.
  const offPlan = new Set((rows ?? []).find((r) => r.step_key === "report_checklist")?.skipped ?? []);
  const items = reportTodos(cleanReport(audit.report).checklist, checklist).flatMap((p) =>
    p.sections.flatMap((s) => s.todos.filter((t) => t.noApproval && !offPlan.has(t.key)).map((t) => ({ ...t, pillar: p.title }))),
  );
  const row = (rows ?? []).find((r) => r.step_key === INITIATION_STEP_KEY);
  const answers: Record<string, InitiationAnswer> = {};
  for (const k of row?.checked ?? []) answers[k] = "confirm";
  for (const k of row?.skipped ?? []) answers[k] = "deny";
  const notes = (row?.notes ?? {}) as InitiationNotes;
  return {
    items,
    answers,
    submittedAt: notes.submitted_at ?? null,
    submittedBy: notes.submitted_by ?? null,
    assignedTo: notes.assigned_to ?? null,
  };
}

// The 1-on-1 scheduler link (Step Builder > Existing Setups), if set.
export async function schedulerUrl(db: SupabaseClient<Database>): Promise<string | null> {
  const { data } = await db.from("app_settings").select("value").eq("key", "scheduler_url").maybeSingle();
  const url = data?.value?.trim() ?? "";
  return /^https:\/\//i.test(url) ? url : null;
}
