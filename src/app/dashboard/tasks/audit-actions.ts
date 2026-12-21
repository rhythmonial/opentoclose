"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Audit Setups: saves one edit to the audit checklist (a name or the
// client's wording). An empty value goes back to the original.
export async function saveAuditOverride(id: string, value: string): Promise<{ ok: boolean; error?: string }> {
  const key = String(id).slice(0, 300);
  if (!/^(step|section|group|label|client_label|report|reportYes|reportNo|reportOn|reportOff|reportNone):/.test(key)) {
    return { ok: false, error: "Unknown field." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev" && profile?.role !== "dev_admin") return { ok: false, error: "Staff only." };
  const text = String(value).replace(/\r\n/g, "\n").slice(0, 20000);
  const { error } = text.trim()
    ? await supabase
        .from("audit_checklist_overrides")
        .upsert({ id: key, value: text, updated_at: new Date().toISOString() }, { onConflict: "id" })
    : await supabase.from("audit_checklist_overrides").delete().eq("id", key);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/tasks");
  return { ok: true };
}
