import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { connectionsFor } from "@/lib/contactConnections";

type Db = SupabaseClient<Database>;

// Everyone to copy on an email to these addresses: each one's connections
// in Contacts (their team and their other contact records). Keyed by each
// address (lowercase).
export async function connectedEmails(db: Db, emails: string[]): Promise<Map<string, string[]>> {
  const wanted = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const out = new Map<string, string[]>();
  if (wanted.length === 0) return out;
  const [{ data: contacts }, { data: links }] = await Promise.all([
    db.from("email_contacts").select("id, email, first_name, last_name").limit(5000),
    db.from("email_contact_links").select("a, b, kind").limit(5000),
  ]);
  const all = (contacts ?? []).map((c) => ({ ...c, email: c.email.toLowerCase() }));
  for (const email of wanted) {
    const contact = all.find((c) => c.email === email);
    if (!contact) continue;
    const { samePerson, sameTeam } = connectionsFor(contact, all, links ?? []);
    out.set(email, [...new Set([...sameTeam, ...samePerson].map((c) => c.email))].filter((e) => e !== email));
  }
  return out;
}

// To and cc for an email to these people: their connections (and anyone in
// alsoCc) are copied, not counting anyone already on the To line.
export async function recipientsFor(db: Db, to: string[], alsoCc: string[] = []) {
  const toList = [...new Set(to.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const map = await connectedEmails(db, toList);
  const cc = new Set(alsoCc.map((e) => e.trim().toLowerCase()).filter(Boolean));
  for (const list of map.values()) for (const e of list) cc.add(e);
  for (const e of toList) cc.delete(e);
  return { to: toList, cc: [...cc] };
}
