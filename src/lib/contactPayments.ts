import "server-only";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { AUDIT_REF_PREFIX } from "@/lib/audits";

type Db = ReturnType<typeof createAdminClient>;
const UUID = /^[0-9a-f-]{36}$/i;

// Everyone who pays us is a contact: the one with that email (main or
// extra), or a new one. Fills in a missing name or company.
export async function ensureContact(
  db: Db,
  email: string,
  info: { name?: string | null; company?: string | null; phone?: string | null } = {},
): Promise<string | null> {
  const clean = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return null;
  const [first = "", ...rest] = (info.name ?? "").trim().split(/\s+/);
  const { data: found } = await db
    .from("email_contacts")
    .select("id, first_name, last_name, company, phone, stage")
    .or(`email.ilike.${clean},emails.cs.{${clean}}`)
    .limit(1)
    .maybeSingle();
  if (found) {
    await db
      .from("email_contacts")
      .update({
        first_name: found.first_name || first || null,
        last_name: found.last_name || rest.join(" ") || null,
        company: found.company || info.company || null,
        phone: found.phone || info.phone || null,
        // A buyer is a client (Archived is only ever changed by hand).
        stage: found.stage === "archived" ? "archived" : "client",
        updated_at: new Date().toISOString(),
      })
      .eq("id", found.id);
    return found.id;
  }
  const { data, error } = await db
    .from("email_contacts")
    .insert({
      email: clean,
      first_name: first || null,
      last_name: rest.join(" ") || null,
      company: info.company || null,
      phone: info.phone || null,
      source: "purchase",
      stage: "client",
    })
    .select("id")
    .single();
  if (error) {
    console.error(`Couldn't save the contact ${clean}: ${error.message}`);
    return null;
  }
  return data.id;
}

async function accountFor(db: Db, email: string, ownerId?: string | null): Promise<string | null> {
  if (ownerId && UUID.test(ownerId)) {
    const { data } = await db.from("profiles").select("client_account_id").eq("id", ownerId).maybeSingle();
    if (data?.client_account_id) return data.client_account_id;
  }
  const { data } = await db
    .from("profiles")
    .select("client_account_id")
    .ilike("email", email)
    .not("client_account_id", "is", null)
    .limit(1)
    .maybeSingle();
  return data?.client_account_id ?? null;
}

// A paid Stripe Checkout (any kind) in the payer's contact history. Safe to
// call more than once for the same payment. Never throws.
export async function recordCheckout(db: Db, session: Stripe.Checkout.Session) {
  try {
    if (session.payment_status !== "paid") return;
    const email = (session.customer_details?.email ?? session.customer_email ?? "").trim().toLowerCase();
    if (!email) return;
    const { data: already } = await db.from("contact_payments").select("id").eq("stripe_session_id", session.id).maybeSingle();
    if (already) return;
    // Only this site's payments (the Stripe account also takes payments
    // for other businesses): a site checkout, an audit, or one of our links.
    const linkId = typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
    const ours =
      Boolean(session.metadata?.kind) ||
      Boolean(session.metadata?.client_id) ||
      (session.client_reference_id ?? "").startsWith(AUDIT_REF_PREFIX) ||
      (linkId ? Boolean((await db.from("payment_links").select("id").eq("stripe_link_id", linkId).maybeSingle()).data) : false);
    if (!ours) return;
    let description = "";
    try {
      const { data: items } = await getStripe().checkout.sessions.listLineItems(session.id, { limit: 10 });
      description = items.map((i) => `${(i.quantity ?? 1) > 1 ? `${i.quantity} × ` : ""}${i.description ?? ""}`).filter(Boolean).join(", ");
    } catch {}
    const meta = session.metadata ?? {};
    const ref = session.client_reference_id ?? "";
    const auditId =
      [meta.audit_request_id, meta.audit_id, ref.startsWith(AUDIT_REF_PREFIX) ? ref.slice(AUDIT_REF_PREFIX.length) : ""].find(
        (x) => x && UUID.test(x),
      ) ?? null;
    let contactId = await ensureContact(db, email, {
      name: session.customer_details?.name,
      company: session.customer_details?.business_name,
      phone: session.customer_details?.phone,
    });
    // An audit paid by a teammate goes on the account owner's record.
    let recordEmail = email;
    if (auditId) {
      const { data: audit } = await db.from("audit_requests").select("owner_contact_id").eq("id", auditId).maybeSingle();
      if (audit?.owner_contact_id && audit.owner_contact_id !== contactId) {
        const payer = [session.customer_details?.name, email].filter(Boolean)[0];
        description = `${description || "Payment"} (paid by ${payer})`;
        contactId = audit.owner_contact_id;
        const { data: owner } = await db.from("email_contacts").select("email").eq("id", contactId).maybeSingle();
        if (owner?.email) recordEmail = owner.email.toLowerCase();
      }
    }
    await db.from("contact_payments").insert({
      contact_id: contactId,
      email: recordEmail,
      amount_cents: session.amount_total ?? 0,
      description: description || meta.kind || "Payment",
      kind: session.payment_link ? "payment_link" : (meta.kind ?? (auditId ? "audit" : "")),
      stripe_session_id: session.id,
      stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null),
      client_account_id: await accountFor(db, email, meta.client_id),
      audit_id: auditId,
      paid_at: new Date((session.created ?? Date.now() / 1000) * 1000).toISOString(),
    });
  } catch (err) {
    console.error(`Couldn't record payment ${session.id} on its contact:`, err);
  }
}

// A monthly renewal (the first payment is its checkout, recorded there).
export async function recordInvoice(db: Db, invoice: Stripe.Invoice) {
  try {
    // Only monthly renewals of this site's plan (a payment link's own
    // invoice is its checkout, already recorded).
    if (invoice.billing_reason !== "subscription_cycle" || !invoice.amount_paid) return;
    const subId = invoice.parent?.subscription_details?.subscription;
    const sub = typeof subId === "string" ? subId : subId?.id;
    if (!sub) return;
    const { data: ours } = await db.from("subscriptions").select("id").eq("stripe_subscription_id", sub).maybeSingle();
    if (!ours) return;
    const email = (invoice.customer_email ?? "").trim().toLowerCase();
    if (!email || !invoice.id) return;
    const { data: already } = await db.from("contact_payments").select("id").eq("stripe_invoice_id", invoice.id).maybeSingle();
    if (already) return;
    const contactId = await ensureContact(db, email, { name: invoice.customer_name });
    await db.from("contact_payments").insert({
      contact_id: contactId,
      email,
      amount_cents: invoice.amount_paid,
      description: invoice.lines?.data?.[0]?.description ?? "Monthly access",
      kind: "renewal",
      stripe_invoice_id: invoice.id,
      stripe_payment_intent: await invoicePaymentIntent(invoice.id),
      client_account_id: await accountFor(db, email),
      paid_at: new Date((invoice.status_transitions?.paid_at ?? invoice.created) * 1000).toISOString(),
    });
  } catch (err) {
    console.error(`Couldn't record invoice ${invoice.id} on its contact:`, err);
  }
}

// Once: every paid checkout and renewal already in Stripe (from the daily
// check). Marked done in app_settings.
export async function backfillContactPayments(db: Db): Promise<number | null> {
  const { data: flag } = await db.from("app_settings").select("value").eq("key", "contact_payments_backfilled").maybeSingle();
  if (flag?.value) return null;
  const stripe = getStripe();
  let count = 0;
  for await (const session of stripe.checkout.sessions.list({ limit: 100 })) {
    if (session.payment_status !== "paid") continue;
    await recordCheckout(db, session);
    count++;
  }
  for await (const invoice of stripe.invoices.list({ limit: 100, status: "paid" })) {
    await recordInvoice(db, invoice);
  }
  await db.from("app_settings").upsert({ key: "contact_payments_backfilled", value: new Date().toISOString(), updated_at: new Date().toISOString() });
  return count;
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));

async function invoicePaymentIntent(invoiceId: string): Promise<string | null> {
  try {
    const { data } = await getStripe().invoicePayments.list({ invoice: invoiceId, limit: 1 });
    return idOf(data[0]?.payment?.payment_intent);
  } catch {
    return null;
  }
}

// A refund in Stripe onto the payment in the contact's history (if it's one
// of ours): its refunded amount becomes the charge's total refunded.
export async function recordRefund(db: Db, charge: Stripe.Charge) {
  try {
    const pi = idOf(charge.payment_intent);
    if (!pi) return;
    let { data: row } = await db.from("contact_payments").select("id, refunded_at").eq("stripe_payment_intent", pi).maybeSingle();
    if (!row) {
      // Recorded before payments kept their Stripe payment: find it by its
      // checkout or invoice.
      const stripe = getStripe();
      const { data: sessions } = await stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 });
      if (sessions[0]) {
        row = (await db.from("contact_payments").select("id, refunded_at").eq("stripe_session_id", sessions[0].id).maybeSingle()).data;
      }
      if (!row) {
        const { data: paid } = await stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: pi }, limit: 1 });
        const invoiceId = idOf(paid[0]?.invoice);
        if (invoiceId) row = (await db.from("contact_payments").select("id, refunded_at").eq("stripe_invoice_id", invoiceId).maybeSingle()).data;
      }
    }
    if (!row) return;
    // When it was refunded: the latest refund's time if Stripe sent it, else
    // now (kept once set, so the daily catch-up doesn't move it).
    const refundedAt =
      charge.amount_refunded > 0
        ? (row.refunded_at ?? new Date((charge.refunds?.data?.[0]?.created ?? Math.floor(Date.now() / 1000)) * 1000).toISOString())
        : null;
    await db
      .from("contact_payments")
      .update({ refunded_cents: charge.amount_refunded, stripe_payment_intent: pi, refunded_at: refundedAt })
      .eq("id", row.id);
  } catch (err) {
    console.error(`Couldn't record the refund on ${charge.id}:`, err);
  }
}

// Refunds made in the last few days (from the daily check), in case the
// webhook doesn't send refunds.
export async function syncRecentRefunds(db: Db): Promise<number> {
  const stripe = getStripe();
  const since = Math.floor(Date.now() / 1000) - 3 * 86400;
  const charges = new Set<string>();
  for await (const refund of stripe.refunds.list({ created: { gte: since }, limit: 100 })) {
    const id = idOf(refund.charge);
    if (id && refund.status !== "failed" && refund.status !== "canceled") charges.add(id);
  }
  for (const id of charges) await recordRefund(db, await stripe.charges.retrieve(id));
  return charges.size;
}
