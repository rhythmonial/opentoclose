import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { convertAuditToClient, hoursFromSession } from "@/lib/auditClient";
import { addHourLot } from "@/lib/hourLots";

type Db = ReturnType<typeof createAdminClient>;

// Hours bought through the standard hourly or bundle link by someone who
// isn't a fresh audit: added to the account of whoever on our site has that
// email. No match: they're saved as a contact and a client with their own
// login (no password yet), in Clients > Unassigned for Josie to place.
async function creditLinkHours(
  db: Db,
  session: Stripe.Checkout.Session,
  email: string,
  name: string,
  kind: string,
): Promise<{ accountId: string | null; hours: number; created: boolean; error?: string }> {
  // Stripe can send the same payment more than once: credit it once.
  const source = `link_${kind}:${session.id}`;
  const { data: done } = await db.from("hour_lots").select("client_account_id, hours").eq("source", source).maybeSingle();
  if (done) return { accountId: done.client_account_id, hours: Number(done.hours), created: false };
  const hours = await hoursFromSession(session, null);
  if (!email || hours <= 0) return { accountId: null, hours, created: false, error: "No email or hours on the payment." };
  const { data: person } = await db
    .from("profiles")
    .select("client_account_id")
    .ilike("email", email)
    .not("client_account_id", "is", null)
    .limit(1)
    .maybeSingle();
  let accountId = person?.client_account_id ?? null;
  let created = false;
  const [first = "", ...rest] = name && name !== email ? name.trim().split(/\s+/) : [];
  if (!accountId) {
    // The contact.
    const { data: contact } = await db.from("email_contacts").select("id").ilike("email", email).maybeSingle();
    if (!contact) {
      await db.from("email_contacts").insert({
        email,
        first_name: first || null,
        last_name: rest.join(" ") || null,
        source: "payment",
        stage: "client",
      });
    }
    // Their client account, waiting to be placed.
    const business = session.customer_details?.business_name || name || email;
    const { data: account, error } = await db
      .from("client_accounts")
      .insert({ name: business, unassigned: true, hours_purchased: 0 })
      .select("id")
      .single();
    if (error || !account) return { accountId: null, hours, created: false, error: error?.message ?? "Couldn't make the client." };
    accountId = account.id;
    created = true;
    const { data: user, error: userError } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { role: "client_owner", client_account_id: accountId, business_name: business },
    });
    if (user?.user) {
      await db
        .from("profiles")
        .update({ first_name: first || null, last_name: rest.join(" ") || null, name: name && name !== email ? name : null })
        .eq("id", user.user.id);
    } else {
      console.error(`Couldn't make a login for ${email}: ${userError?.message}`);
    }
  }
  const { data: acct } = await db.from("client_accounts").select("hours_purchased").eq("id", accountId).single();
  await db
    .from("client_accounts")
    .update({ hours_purchased: Number(acct?.hours_purchased ?? 0) + hours })
    .eq("id", accountId);
  await addHourLot(db, accountId, hours, source);
  return { accountId, hours, created };
}

// A payment through one of the site's invoice links. An audit's upsell link
// marks that audit Upsold. A standard hourly or bundle link marks the
// payer's latest delivered audit Upsold (matched by email). Josie gets an
// email either way. Returns an error to have Stripe retry, or null.
export async function handleLinkPayment(session: Stripe.Checkout.Session): Promise<string | null> {
  const linkId = typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
  if (!linkId) return null;
  const db = createAdminClient();
  const { data: link } = await db.from("payment_links").select("*").eq("stripe_link_id", linkId).maybeSingle();
  if (!link) return null;

  const email = (session.customer_details?.email ?? "").toLowerCase();
  const payer = session.customer_details?.name || email || "Someone";
  const paid = ((session.amount_total ?? 0) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

  // Which audit it's for.
  let auditId: string | null = link.kind === "upsell" ? link.audit_id : null;
  if (!auditId && (link.kind === "hourly" || link.kind === "bundle") && email) {
    const { data: audit } = await db
      .from("audit_requests")
      .select("id")
      .ilike("email", email)
      .in("status", ["delivered", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    auditId = audit?.id ?? null;
  }

  let auditName: string | null = null;
  if (auditId) {
    const { data: audit } = await db.from("audit_requests").select("name, team_name, status, upsell_hours").eq("id", auditId).maybeSingle();
    if (audit) {
      auditName = `${audit.name} (${audit.team_name})`;
      if (audit.status !== "upsold") {
        const now = new Date().toISOString();
        const { error } = await db.from("audit_requests").update({ status: "upsold", updated_at: now }).eq("id", auditId);
        if (error) return error.message;
      }
      const hours = await hoursFromSession(session, audit.upsell_hours ? Number(audit.upsell_hours) : null);
      await convertAuditToClient(db, auditId, hours, email);
    }
  }

  // Hourly or bundle hours that aren't from a fresh audit: onto their
  // account (or a new unassigned client).
  const credit =
    !auditId && (link.kind === "hourly" || link.kind === "bundle")
      ? await creditLinkHours(db, session, email, session.customer_details?.name ?? "", link.kind)
      : null;

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  await sendCanned(
    "auto_payment_received",
    {
      name: payer,
      payer: `${payer}${email && payer !== email ? ` (${email})` : ""}`,
      amount: paid,
      description: link.description,
      details: [
        auditName ? `Their audit, ${auditName}, is now marked Upsold and added to Existing OTC Setups.` : "",
        credit?.accountId && !credit.created ? `${credit.hours} hours were added to their account (good for 12 months).` : "",
        credit?.created
          ? `We didn't recognize ${email}, so they're saved as a contact and a new client in Clients > Unassigned, with ${credit.hours} hours (good for 12 months). Open them to pick New or Existing setup.`
          : "",
        credit?.error ? `Their hours couldn't be added: ${credit.error} Please add them by hand.` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      button: auditId ? "Open the audit" : credit?.accountId ? "Open the client" : "See payments",
      link: auditId
        ? `${site}/admin/audits/${auditId}`
        : credit?.accountId
          ? `${site}/dashboard/clients/${credit.accountId}`
          : `${site}/dashboard/payments`,
    },
    {
    to: SUPPORT_INBOX,
    subject: `Payment received: ${paid} from ${payer}`,
    heading: "Invoice link paid",
    body: [
      `${payer}${email && payer !== email ? ` (${email})` : ""} paid ${paid}.`,
      `For: ${link.description}`,
      auditName ? `Their audit, ${auditName}, is now marked Upsold and added to Existing OTC Setups.` : "",
      credit?.accountId && !credit.created ? `${credit.hours} hours were added to their account (good for 12 months).` : "",
      credit?.created
        ? `We didn't recognize ${email}, so they're saved as a contact and a new client in Clients > Unassigned, with ${credit.hours} hours (good for 12 months). Open them to pick New or Existing setup.`
        : "",
      credit?.error ? `Their hours couldn't be added: ${credit.error} Please add them by hand.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    ctaLabel: auditId ? "Open the audit" : credit?.accountId ? "Open the client" : "See payments",
    ctaUrl: auditId
      ? `${site}/admin/audits/${auditId}`
      : credit?.accountId
        ? `${site}/dashboard/clients/${credit.accountId}`
        : `${site}/dashboard/payments`,
  });
  return null;
}

// A payment from the price boxes in an audit's report or presentation
// (metadata kind "audit_upsell"): marks the audit Upsold and emails Josie.
export async function handleAuditUpsellPayment(session: Stripe.Checkout.Session): Promise<string | null> {
  const auditId = session.metadata?.audit_id;
  if (!auditId) return null;
  const db = createAdminClient();
  const { data: audit } = await db.from("audit_requests").select("name, team_name, status, upsell_hours").eq("id", auditId).maybeSingle();
  if (!audit) return null;
  if (audit.status !== "upsold") {
    const { error } = await db.from("audit_requests").update({ status: "upsold", updated_at: new Date().toISOString() }).eq("id", auditId);
    if (error) return error.message;
  }
  const email = (session.customer_details?.email ?? "").toLowerCase();
  const hours = await hoursFromSession(session, audit.upsell_hours ? Number(audit.upsell_hours) : null);
  await convertAuditToClient(db, auditId, hours, email);
  const payer = session.customer_details?.name || email || audit.name;
  const paid = ((session.amount_total ?? 0) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const plan = session.metadata?.plan === "hourly" ? "pay as you go hours" : "the 10-hour bundle";
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  await sendCanned(
    "auto_setup_paid",
    {
      name: payer,
      payer: `${payer}${email && payer !== email ? ` (${email})` : ""}`,
      amount: paid,
      plan,
      audit: `${audit.name} (${audit.team_name})`,
      link: `${site}/admin/audits/${auditId}`,
    },
    {
    to: SUPPORT_INBOX,
    subject: `Setup paid: ${paid} from ${payer}`,
    heading: "Setup paid from an audit",
    body: `${payer}${email && payer !== email ? ` (${email})` : ""} paid ${paid} for ${plan} (audit fee credited).\nTheir audit, ${audit.name} (${audit.team_name}), is now marked Upsold and added to Existing OTC Setups.`,
    ctaLabel: "Open the audit",
    ctaUrl: `${site}/admin/audits/${auditId}`,
  });
  return null;
}
