import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type Person = { first_name: string; last_name: string; email: string; phone: string; company?: string };

// Saves the account owner as a contact (the existing one with that email,
// filling in what it's missing) and links it to the audit as its owner.
export async function setOwnerContact(db: SupabaseClient<Database>, auditId: string, p: Person): Promise<string | null> {
  const email = p.email.trim().toLowerCase();
  if (!email) return null;
  const { data: existing } = await db
    .from("email_contacts")
    .select("id, first_name, last_name, phone, company")
    .ilike("email", email)
    .maybeSingle();
  let id = existing?.id ?? null;
  if (existing) {
    await db
      .from("email_contacts")
      .update({
        first_name: p.first_name || existing.first_name,
        last_name: p.last_name || existing.last_name,
        phone: p.phone || existing.phone,
        company: existing.company || p.company || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
  } else {
    const { data, error } = await db
      .from("email_contacts")
      .insert({
        email,
        first_name: p.first_name || null,
        last_name: p.last_name || null,
        phone: p.phone || null,
        company: p.company || null,
        source: "audit",
        stage: "client",
      })
      .select("id")
      .single();
    if (error) {
      console.error(`Couldn't save the owner contact for audit ${auditId}: ${error.message}`);
      return null;
    }
    id = data.id;
  }
  await db.from("audit_requests").update({ owner_contact_id: id }).eq("id", auditId);
  return id;
}
