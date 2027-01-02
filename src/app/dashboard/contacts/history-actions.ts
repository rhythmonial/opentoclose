"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { accountLots, hoursUsedBy, nextExpiring } from "@/lib/hourLots";
import { statusLabel } from "@/lib/audits";
import { revalidatePath } from "next/cache";
import { easternToISO } from "@/lib/staff";

export type ContactHistory = {
  payments: {
    id: string;
    paid_at: string;
    kind: string;
    description: string;
    amount_cents: number;
    refunded_cents: number;
    refunded_at: string | null;
    undated: boolean;
    audit_id: string | null;
    client_account_id: string | null;
  }[];
  audits: { id: string; team_name: string; status: string; requested: string; delivered: string | null }[];
  clients: {
    id: string;
    name: string;
    setup: string;
    past: boolean;
    hoursPurchased: number;
    hoursUsed: number;
    expiring: { hours: number; on: string } | null;
  }[];
  // Follow-ups logged with them (from Leads).
  followUps: { id: string; channel: string; body: string; occurred_at: string }[];
};

// A contact's payments (everything paid through Stripe) and services (their
// audits and client accounts), matched by any of their emails.
export async function contactHistory(contactId: string): Promise<ContactHistory | { error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(contactId)) return { error: "Something's off." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev" && me?.role !== "dev_admin") return { error: "Staff only." };

  const db = createAdminClient();
  const { data: contact } = await db.from("email_contacts").select("id, email, emails").eq("id", contactId).maybeSingle();
  if (!contact) return { error: "That contact is gone." };
  const emails = [...new Set([contact.email, ...(contact.emails ?? [])].map((e) => e.trim().toLowerCase()).filter(Boolean))];
  // Emails as a PostgREST list (quoted, so commas or dots in them are safe).
  const inList = `(${emails.map((e) => `"${e.replace(/"/g, "")}"`).join(",")})`;

  const [{ data: payments }, { data: audits }, { data: people }, { data: followUps }] = await Promise.all([
    db
      .from("contact_payments")
      .select("id, paid_at, kind, description, amount_cents, refunded_cents, refunded_at, undated, audit_id, client_account_id")
      .or(`contact_id.eq.${contactId},email.in.${inList}`)
      .order("paid_at", { ascending: false })
      .limit(100),
    db
      .from("audit_requests")
      .select("id, team_name, status, created_at, delivered_at")
      .or(`owner_contact_id.eq.${contactId},email.in.${inList}`)
      .order("created_at", { ascending: false }),
    db.from("profiles").select("client_account_id, email").in("email", emails).not("client_account_id", "is", null),
    db.from("contact_followups").select("id, channel, body, occurred_at").in("email", emails).order("occurred_at", { ascending: false }),
  ]);

  // Their accounts: ones they're on, and ones their payments were for (past
  // setups from before the site have no logins).
  const accountIds = [
    ...new Set([
      ...(people ?? []).map((p) => p.client_account_id!),
      ...(payments ?? []).map((p) => p.client_account_id).filter((id): id is string => Boolean(id)),
    ]),
  ];
  const { data: accounts } = accountIds.length
    ? await db.from("client_accounts").select("id, name, setup_path, unassigned, hours_purchased, status").in("id", accountIds)
    : { data: [] };
  const clients = await Promise.all(
    (accounts ?? []).map(async (a) => ({
      id: a.id,
      name: a.name,
      setup: a.unassigned
        ? "Unassigned"
        : a.status === "completed" || a.status === "churned"
          ? "Past OTC Setup"
          : a.setup_path === "existing"
            ? "Existing Setup"
            : "New Setup",
      past: a.status === "completed" || a.status === "churned",
      hoursPurchased: Number(a.hours_purchased),
      hoursUsed: await hoursUsedBy(db, a.id),
      expiring: nextExpiring(await accountLots(db, a.id)),
    })),
  );

  return {
    followUps: followUps ?? [],
    payments: payments ?? [],
    audits: (audits ?? []).map((a) => ({
      id: a.id,
      team_name: a.team_name,
      status: statusLabel(a.status),
      requested: a.created_at,
      delivered: a.delivered_at,
    })),
    clients,
  };
}

// Set when a payment was made, and how much was refunded and when (for
// payments from before the site, or to correct one). Josie only.
export async function updatePaymentDates(input: {
  id: string;
  paidOn: string;
  refundedCents: number;
  refundedOn: string;
}): Promise<{ ok: true; paid_at: string; refunded_cents: number; refunded_at: string | null; undated: boolean } | { error: string }> {
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  if (!/^[0-9a-f-]{36}$/i.test(input.id)) return { error: "Something's off." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev") return { error: "Only Josie can change payments." };
  const db = createAdminClient();
  const { data: row } = await db.from("contact_payments").select("amount_cents, paid_at, undated").eq("id", input.id).maybeSingle();
  if (!row) return { error: "That payment is gone." };
  const refunded = Math.max(0, Math.min(row.amount_cents, Math.round(Number(input.refundedCents) || 0)));
  const update = {
    paid_at: DATE.test(input.paidOn) ? easternToISO(`${input.paidOn}T12:00`) : row.paid_at,
    undated: DATE.test(input.paidOn) ? false : row.undated,
    refunded_cents: refunded,
    refunded_at: refunded > 0 && DATE.test(input.refundedOn) ? easternToISO(`${input.refundedOn}T12:00`) : null,
  };
  const { error } = await db.from("contact_payments").update(update).eq("id", input.id);
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/dashboard/payments");
  revalidatePath("/dashboard/tracking");
  return { ok: true, ...update };
}
