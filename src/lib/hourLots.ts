import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type Db = SupabaseClient<Database>;
export type Lot = Database["public"]["Tables"]["hour_lots"]["Row"] & { remaining: number };

// Hours bought are good for 12 months (see the Terms). Each purchase is a
// batch here; hours used come out of the oldest batch first.
export async function addHourLot(db: Db, accountId: string, hours: number, source: string, purchasedAt = new Date()) {
  if (!(hours > 0)) return;
  const expires = new Date(purchasedAt);
  expires.setFullYear(expires.getFullYear() + 1);
  const { error } = await db.from("hour_lots").insert({
    client_account_id: accountId,
    hours,
    purchased_at: purchasedAt.toISOString(),
    expires_at: expires.toISOString(),
    source,
  });
  if (error) console.error(`Couldn't record ${hours} hours for ${accountId}: ${error.message}`);
}

// The hours the team has logged for anyone on the account.
export async function hoursUsedBy(db: Db, accountId: string): Promise<number> {
  const { data: members } = await db.from("profiles").select("id").eq("client_account_id", accountId);
  const ids = (members ?? []).map((m) => m.id);
  if (!ids.length) return 0;
  const { data: log } = await db.from("hours_log").select("hours").in("client_id", ids);
  return (log ?? []).reduce((sum, h) => sum + Number(h.hours), 0);
}

// Each batch with what's left of it: hours used fill the oldest first, and
// an expired batch's leftover is gone (its expired_hours).
export function withRemaining(lots: Database["public"]["Tables"]["hour_lots"]["Row"][], used: number): Lot[] {
  let pool = used;
  return [...lots]
    .sort((a, b) => a.purchased_at.localeCompare(b.purchased_at))
    .map((l) => {
      const usable = Math.max(0, Number(l.hours) - Number(l.expired_hours));
      const taken = Math.min(usable, pool);
      pool -= taken;
      return { ...l, remaining: Math.round((usable - taken) * 100) / 100 };
    });
}

export async function accountLots(db: Db, accountId: string): Promise<Lot[]> {
  const [{ data: lots }, used] = await Promise.all([
    db.from("hour_lots").select("*").eq("client_account_id", accountId),
    hoursUsedBy(db, accountId),
  ]);
  return withRemaining(lots ?? [], used);
}

// The next batch to run out that still has hours left.
export function nextExpiring(lots: Lot[]): { hours: number; on: string } | null {
  const now = new Date().toISOString();
  const next = lots.filter((l) => !l.expired_at && l.remaining > 0 && l.expires_at > now).sort((a, b) => a.expires_at.localeCompare(b.expires_at))[0];
  return next ? { hours: next.remaining, on: next.expires_at } : null;
}
