import "server-only";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { UPSELL_BUNDLE } from "@/lib/audits";
import { addHourLot } from "@/lib/hourLots";

type Db = ReturnType<typeof createAdminClient>;

// The setup hours a checkout bought: 10 per bundle, 1 per hourly unit.
// Falls back to the audit's estimate when the line items don't say.
export async function hoursFromSession(session: Stripe.Checkout.Session, fallback: number | null): Promise<number> {
  try {
    const { data } = await getStripe().checkout.sessions.listLineItems(session.id, { limit: 20 });
    let hours = 0;
    for (const item of data) {
      const qty = item.quantity ?? 1;
      const name = `${item.description ?? ""}`;
      if (/bundle/i.test(name)) hours += qty * UPSELL_BUNDLE.hours;
      else if (/hour|pay as you go/i.test(name)) hours += qty;
    }
    if (hours > 0) return hours;
  } catch (err) {
    console.error(`Couldn't read line items for ${session.id}:`, err);
  }
  return fallback && fallback > 0 ? fallback : 0;
}

// A paid audit upsell makes them a client: an Existing OTC Setup account
// (theirs if they already have one, else a new one with no login yet; it
// becomes theirs when they sign up with that email), the hours added, the
// audit linked to it, and their lead marked won. Never throws: a failure
// here is logged and Josie can finish it by hand.
export async function convertAuditToClient(db: Db, auditId: string, hours: number, payerEmail: string) {
  try {
    const { data: audit } = await db
      .from("audit_requests")
      .select("id, name, email, team_name, client_account_id")
      .eq("id", auditId)
      .maybeSingle();
    if (!audit) return;
    const emails = [...new Set([audit.email, payerEmail].map((e) => (e ?? "").trim().toLowerCase()).filter(Boolean))];

    let accountId = audit.client_account_id;
    if (!accountId) {
      for (const email of emails) {
        const { data: profile } = await db
          .from("profiles")
          .select("client_account_id")
          .ilike("email", email)
          .not("client_account_id", "is", null)
          .limit(1)
          .maybeSingle();
        if (profile?.client_account_id) {
          accountId = profile.client_account_id;
          break;
        }
      }
    }
    if (!accountId) {
      const { data: created, error } = await db
        .from("client_accounts")
        .insert({ name: audit.team_name?.trim() || audit.name, setup_path: "existing", hours_purchased: 0 })
        .select("id")
        .single();
      if (error || !created) {
        console.error(`Couldn't create a client for audit ${auditId}: ${error?.message}`);
        return;
      }
      accountId = created.id;
    }

    const { data: account } = await db.from("client_accounts").select("hours_purchased").eq("id", accountId).single();
    await db
      .from("client_accounts")
      .update({ setup_path: "existing", hours_purchased: Number(account?.hours_purchased ?? 0) + hours })
      .eq("id", accountId);
    await addHourLot(db, accountId, hours, "audit_upsell");
    await db.from("audit_requests").update({ client_account_id: accountId }).eq("id", auditId);
    await addAuditMembers(db, accountId, auditId);

    for (const email of emails) {
      const { data: lead } = await db
        .from("leads")
        .select("id")
        .ilike("email", email)
        .is("converted_client_account_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lead) {
        await db
          .from("leads")
          .update({ status: "won", converted_client_account_id: accountId, archived_at: null, updated_at: new Date().toISOString() })
          .eq("id", lead.id);
        break;
      }
    }
  } catch (err) {
    console.error(`Couldn't make audit ${auditId} a client:`, err);
  }
}

// The people from an audit, added to the client's team: the team owner
// contact (when there is one) and whoever asked for the audit. The first
// becomes the owner if the account has none; the rest are admins. Each gets
// a login with no password and no email (see addTeamMember). Anyone whose
// email already has a login is left as is.
export async function addAuditMembers(db: Db, accountId: string, auditId: string) {
  try {
    const { data: audit } = await db
      .from("audit_requests")
      .select("name, email, phone, owner_contact_id")
      .eq("id", auditId)
      .maybeSingle();
    if (!audit) return;
    const people: { first: string; last: string; email: string; phone: string | null }[] = [];
    if (audit.owner_contact_id) {
      const { data: c } = await db
        .from("email_contacts")
        .select("first_name, last_name, email, phone")
        .eq("id", audit.owner_contact_id)
        .maybeSingle();
      if (c?.email) people.push({ first: c.first_name ?? "", last: c.last_name ?? "", email: c.email, phone: c.phone ?? null });
    }
    const [first = "", ...rest] = (audit.name ?? "").trim().split(/\s+/);
    if (audit.email) people.push({ first, last: rest.join(" "), email: audit.email, phone: audit.phone ?? null });

    const { data: account } = await db.from("client_accounts").select("name").eq("id", accountId).single();
    const seen = new Set<string>();
    for (const p of people) {
      const email = p.email.trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      seen.add(email);
      const { data: existing } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
      if (existing) continue;
      const { data: owner } = await db
        .from("profiles")
        .select("id")
        .eq("client_account_id", accountId)
        .eq("role", "client_owner")
        .limit(1)
        .maybeSingle();
      const { data: created, error } = await db.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { role: owner ? "client_admin" : "client_owner", client_account_id: accountId, business_name: account?.name },
      });
      if (error || !created.user) {
        console.error(`Couldn't add ${email} to account ${accountId}: ${error?.message}`);
        continue;
      }
      await db
        .from("profiles")
        .update({
          first_name: p.first || null,
          last_name: p.last || null,
          name: [p.first, p.last].filter(Boolean).join(" ") || null,
          phone: p.phone,
        })
        .eq("id", created.user.id);
    }
  } catch (err) {
    console.error(`Couldn't add the audit's people to account ${accountId}:`, err);
  }
}
