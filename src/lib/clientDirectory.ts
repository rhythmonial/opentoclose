import { createAdminClient } from "@/lib/supabase/admin";

export type Person = { id: string; name: string; email: string };
export type DirectoryAccount = { id: string; name: string; status: string; people: Person[] };

const personName = (p: { name: string | null; first_name: string | null; last_name: string | null; email: string | null }) =>
  p.name || [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email || "Team member";

// Every client business with its people (the owner and team), for the
// client pickers. Owners first, then the team by name.
export async function clientDirectory(): Promise<DirectoryAccount[]> {
  const db = createAdminClient();
  const [{ data: accounts }, { data: people }] = await Promise.all([
    db.from("client_accounts").select("id, name, status").order("name"),
    db
      .from("profiles")
      .select("id, client_account_id, name, first_name, last_name, email, role")
      .not("client_account_id", "is", null)
      .in("role", ["client_owner", "client_admin"]),
  ]);
  const byAccount = new Map<string, (Person & { owner: boolean })[]>();
  for (const p of people ?? []) {
    const list = byAccount.get(p.client_account_id!) ?? [];
    list.push({ id: p.id, name: personName(p), email: p.email ?? "", owner: p.role === "client_owner" });
    byAccount.set(p.client_account_id!, list);
  }
  return (accounts ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    status: a.status,
    people: (byAccount.get(a.id) ?? [])
      .sort((x, y) => Number(y.owner) - Number(x.owner) || x.name.localeCompare(y.name))
      .map(({ id, name, email }) => ({ id, name, email })),
  }));
}

// The people a form sent (the picker's hidden "people" field), cleaned up.
export function readPeople(raw: FormDataEntryValue | null): Person[] {
  try {
    const list = JSON.parse(String(raw ?? "[]"));
    if (!Array.isArray(list)) return [];
    return list
      .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
      .slice(0, 50)
      .map((p) => ({ id: p.id.slice(0, 64), name: p.name.slice(0, 200), email: String(p.email ?? "").slice(0, 320) }));
  } catch {
    return [];
  }
}

export function parsePeople(raw: unknown): Person[] {
  return Array.isArray(raw) ? (raw as Person[]).filter((p) => p && typeof p.name === "string") : [];
}
