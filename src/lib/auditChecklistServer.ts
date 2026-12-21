import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AUDIT_CHECKLIST,
  applyAuditOverrides,
  withSectionIds,
  type AuditOverrides,
  type ChecklistStep,
} from "@/lib/auditChecklist";

// The first edits made in Audit Setups (names and wording only), from
// before the checklist moved to the database.
export async function loadAuditOverrides(): Promise<AuditOverrides> {
  const { data, error } = await createAdminClient().from("audit_checklist_overrides").select("id, value");
  if (error) console.error("Couldn't load audit checklist edits:", error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.id, r.value]));
}

// The audit checklist as edited in Audit Setups: the saved one, or the one
// in the code (with those first edits) until it's been saved. Read with the
// admin client: the report, slides and Report Checklist are seen by
// clients too.
export async function loadAuditChecklist(): Promise<ChecklistStep[]> {
  const { data, error } = await createAdminClient().from("audit_checklist").select("steps").eq("id", "current").maybeSingle();
  if (error) console.error("Couldn't load the audit checklist:", error.message);
  if (data && Array.isArray(data.steps)) return withSectionIds(data.steps as unknown as ChecklistStep[]);
  return withSectionIds(applyAuditOverrides(AUDIT_CHECKLIST, await loadAuditOverrides()));
}

// The checklist as it is in the code (for Reset).
export const ORIGINAL_CHECKLIST = withSectionIds(AUDIT_CHECKLIST);
