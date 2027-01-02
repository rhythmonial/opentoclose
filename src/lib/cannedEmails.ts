import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { AUDIT_EMAILS } from "@/lib/auditEmails";

type Db = SupabaseClient<Database>;

// The audit emails as edited in HQ > Emails (canned emails keyed audit_*),
// falling back to the built-in wording for any not there.
export async function auditTemplates(db: Db) {
  const { data } = await db.from("canned_emails").select("key, label, subject, body, sort_order, font").like("key", "audit_%").order("sort_order");
  const saved = new Map((data ?? []).map((r) => [r.key!.slice(6), r]));
  const list = AUDIT_EMAILS.map((t) => {
    const s = saved.get(t.key);
    return s ? { key: t.key, label: s.label, subject: s.subject, body: s.body, font: s.font } : { key: t.key, label: t.label, subject: t.subject, body: t.body, font: "verdana" };
  });
  const order = new Map((data ?? []).map((r) => [r.key!.slice(6), r.sort_order]));
  return list.sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99));
}
