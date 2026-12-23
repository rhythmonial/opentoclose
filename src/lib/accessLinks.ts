import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type Db = SupabaseClient<Database>;
export type LinkKind = "owner" | "welcome";
const UUID = /^[0-9a-f-]{36}$/i;

// The unused, unexpired link for this person (or audit), or a new one.
// Copying it again gives the same link until it's used or runs out.
export async function linkFor(
  db: Db,
  kind: LinkKind,
  target: { auditId?: string | null; accountId?: string | null; userId?: string | null },
): Promise<string | null> {
  let q = db
    .from("access_links")
    .select("token")
    .eq("kind", kind)
    .is("used_at", null)
    .gt("expires_at", new Date(Date.now() + 2 * 86400000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  if (kind === "owner") q = q.eq("audit_id", target.auditId!);
  else q = q.eq("user_id", target.userId!);
  const { data: existing } = await q.maybeSingle();
  if (existing) return existing.token;
  const { data, error } = await db
    .from("access_links")
    .insert({
      kind,
      audit_id: target.auditId ?? null,
      client_account_id: target.accountId ?? null,
      user_id: target.userId ?? null,
    })
    .select("token")
    .single();
  if (error) {
    console.error(`Couldn't make a ${kind} link: ${error.message}`);
    return null;
  }
  return data.token;
}

export type LinkRow = Database["public"]["Tables"]["access_links"]["Row"];

// A link that can still be used: { link } or why not.
export async function openLink(db: Db, kind: LinkKind, token: string): Promise<{ link?: LinkRow; problem?: "missing" | "used" | "expired" }> {
  if (!UUID.test(token)) return { problem: "missing" };
  const { data } = await db.from("access_links").select("*").eq("token", token).eq("kind", kind).maybeSingle();
  if (!data) return { problem: "missing" };
  if (data.used_at) return { link: data, problem: "used" };
  if (new Date(data.expires_at) < new Date()) return { link: data, problem: "expired" };
  return { link: data };
}

// Who's been sent a sign-up link (they count as invited).
export async function welcomeLinkUserIds(db: Db, userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const { data } = await db.from("access_links").select("user_id").eq("kind", "welcome").in("user_id", userIds);
  return new Set((data ?? []).map((r) => r.user_id!).filter(Boolean));
}
