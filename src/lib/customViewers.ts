import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

const UUID = /^[0-9a-f-]{36}$/i;

// A Custom resource is for the contacts picked (from Contacts). Their emails
// (main and any others) are copied onto it, and whoever signs in with one of
// them sees it in their Resource Center.
export async function customViewers(db: SupabaseClient<Database>, formData: FormData, name = "contact_ids") {
  const ids = [...new Set(formData.getAll(name).map(String).filter((id) => UUID.test(id)))].slice(0, 200);
  if (ids.length === 0) return { contact_ids: [] as string[], viewer_emails: [] as string[] };
  const { data } = await db.from("email_contacts").select("id, email, emails").in("id", ids);
  const emails = new Set<string>();
  for (const c of data ?? []) {
    for (const e of [c.email, ...(c.emails ?? [])]) if (e?.includes("@")) emails.add(e.trim().toLowerCase());
  }
  return { contact_ids: (data ?? []).map((c) => c.id), viewer_emails: [...emails] };
}

// Everyone in Contacts, for the picker (name and email).
export async function contactOptions(db: SupabaseClient<Database>) {
  const out: { id: string; name: string; email: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("email_contacts")
      .select("id, first_name, last_name, email")
      .order("first_name")
      .range(from, from + 999);
    for (const c of data ?? []) {
      out.push({ id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" "), email: c.email });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}
