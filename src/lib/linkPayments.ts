import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, SUPPORT_INBOX } from "@/lib/email";
import { convertAuditToClient, hoursFromSession } from "@/lib/auditClient";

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

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  await sendEmail({
    to: SUPPORT_INBOX,
    subject: `Payment received: ${paid} from ${payer}`,
    heading: "Invoice link paid",
    body: [
      `${payer}${email && payer !== email ? ` (${email})` : ""} paid ${paid}.`,
      `For: ${link.description}`,
      auditName ? `Their audit, ${auditName}, is now marked Upsold and added to Existing OTC Setups.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    ctaLabel: auditId ? "Open the audit" : "See payments",
    ctaUrl: auditId ? `${site}/admin/audits/${auditId}` : `${site}/dashboard/stripe`,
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
  await sendEmail({
    to: SUPPORT_INBOX,
    subject: `Setup paid: ${paid} from ${payer}`,
    heading: "Setup paid from an audit",
    body: `${payer}${email && payer !== email ? ` (${email})` : ""} paid ${paid} for ${plan} (audit fee credited).\nTheir audit, ${audit.name} (${audit.team_name}), is now marked Upsold and added to Existing OTC Setups.`,
    ctaLabel: "Open the audit",
    ctaUrl: `${site}/admin/audits/${auditId}`,
  });
  return null;
}
