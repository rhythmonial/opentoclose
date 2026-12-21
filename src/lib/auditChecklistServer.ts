import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { AUDIT_CHECKLIST, applyAuditOverrides, type AuditOverrides, type ChecklistStep } from "@/lib/auditChecklist";

// The edits made in Audit Setups (read with the admin client: the report,
// slides and Report Checklist are seen by clients too).
export async function loadAuditOverrides(): Promise<AuditOverrides> {
  const { data, error } = await createAdminClient().from("audit_checklist_overrides").select("id, value");
  if (error) console.error("Couldn't load audit checklist edits:", error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.id, r.value]));
}

// The audit checklist with those edits.
export async function loadAuditChecklist(): Promise<ChecklistStep[]> {
  return applyAuditOverrides(AUDIT_CHECKLIST, await loadAuditOverrides());
}
