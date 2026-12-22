import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { ChecklistStep } from "@/lib/auditChecklist";
import { existingLessonsFor } from "@/lib/reportChecklist";

// Keeps Existing Setups' lessons matched to Audit Setups: each audit
// section's lesson gets its pillar, section, name and place, and new audit
// sections get a lesson (unpublished). The Report Checklist stays first.
// Lessons whose audit section was deleted are deleted too (they can be
// restored from Recently deleted).
export async function syncExistingLessons(db: SupabaseClient<Database>, checklist: ChecklistStep[]) {
  const want = existingLessonsFor(checklist);
  const { data: have } = await db.from("setup_steps").select("id, key, phase, section, title, sort_order").eq("path", "existing");
  const byKey = new Map((have ?? []).map((l) => [l.key, l]));
  const wanted = new Set(want.map((l) => l.key));
  const gone = (have ?? []).filter((l) => l.key.startsWith("ex_") && !wanted.has(l.key)).map((l) => l.id);
  if (gone.length && want.length) await db.from("setup_steps").delete().in("id", gone);
  for (const [i, l] of want.entries()) {
    const sort_order = 20 + i * 10;
    const cur = byKey.get(l.key);
    if (!cur) {
      await db.from("setup_steps").insert({ path: "existing", step_type: "lesson", is_published: false, sort_order, ...l });
    } else if (cur.phase !== l.phase || cur.section !== l.section || cur.title !== l.title || cur.sort_order !== sort_order) {
      await db.from("setup_steps").update({ phase: l.phase, section: l.section, title: l.title, sort_order }).eq("id", cur.id);
    }
  }
}
