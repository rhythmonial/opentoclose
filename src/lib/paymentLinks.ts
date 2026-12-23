import "server-only";
import { getStripe } from "@/lib/stripe";
import { checkoutNote, invoiceCreation } from "@/lib/invoiceStyle";
import { createAdminClient } from "@/lib/supabase/admin";
import { AUDIT_TEXT_NUMBER, UPSELL_BUNDLE, UPSELL_HOURLY_RATE, isBundleHours, upsellAmount } from "@/lib/audits";

// Stripe payment links ("invoice links") that never expire, to paste into
// emails. Each is saved in payment_links; one that's replaced is turned off
// in Stripe too.

type Kind = "manual" | "upsell" | "hourly" | "bundle";
export type LinkRow = { url: string; amount_cents: number; description: string };

export async function createPaymentLink(input: {
  kind: Kind;
  description: string;
  amountCents: number;
  adjustable?: { max: number } | null;
  email?: string | null;
  auditId?: string | null;
}): Promise<LinkRow> {
  const stripe = getStripe();
  const description = input.description.trim().slice(0, 200);
  const metadata: Record<string, string> = { kind: `link_${input.kind}` };
  if (input.auditId) metadata.audit_id = input.auditId;
  const price = await stripe.prices.create({
    currency: "usd",
    unit_amount: input.amountCents,
    product_data: { name: description },
  });
  const link = await stripe.paymentLinks.create({
    line_items: [
      {
        price: price.id,
        quantity: 1,
        ...(input.adjustable ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: input.adjustable.max } } : {}),
      },
    ],
    metadata,
    invoice_creation: invoiceCreation({ description, kind: metadata.kind, auditId: input.auditId }),
    custom_text: checkoutNote(`Thank you! Questions? Text ${AUDIT_TEXT_NUMBER}.`),
    payment_intent_data: { description, metadata },
  });
  const row = {
    kind: input.kind,
    stripe_link_id: link.id,
    url: link.url,
    description,
    amount_cents: input.amountCents,
    adjustable_quantity: Boolean(input.adjustable),
    email: input.email?.trim() || null,
    audit_id: input.auditId ?? null,
  };
  const { error } = await createAdminClient().from("payment_links").insert(row);
  if (error) throw new Error(error.message);
  return { url: link.url, amount_cents: input.amountCents, description };
}

// Turns a link off (in Stripe and here).
export async function deactivatePaymentLink(stripeLinkId: string) {
  try {
    await getStripe().paymentLinks.update(stripeLinkId, { active: false });
  } catch (err) {
    console.error(`Couldn't turn off payment link ${stripeLinkId}:`, err);
  }
  await createAdminClient().from("payment_links").update({ active: false }).eq("stripe_link_id", stripeLinkId);
}

// The standard links: pay as you go ($125 an hour, choose the hours) and
// the 10-hour bundle ($999, choose how many). Made once, then reused.
export async function standardLink(kind: "hourly" | "bundle"): Promise<LinkRow> {
  const db = createAdminClient();
  const { data } = await db
    .from("payment_links")
    .select("url, amount_cents, description")
    .eq("kind", kind)
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data) return data;
  return kind === "hourly"
    ? createPaymentLink({
        kind,
        description: "OTC Setup - pay as you go (per hour)",
        amountCents: UPSELL_HOURLY_RATE * 100,
        adjustable: { max: 40 },
      })
    : createPaymentLink({
        kind,
        description: "OTC Setup - 10-hour bundle",
        amountCents: UPSELL_BUNDLE.price * 100,
        adjustable: { max: 10 },
      });
}

// An audit's upsell link: its amount (bundles or hourly, the audit fee
// credited). Reused while the amount is the same; replaced when it changes.
export async function upsellLink(audit: { id: string; name: string; team_name: string; upsell_hours: number | null; fee: number }) {
  const hours = audit.upsell_hours ? Number(audit.upsell_hours) : null;
  const amount = upsellAmount(hours, audit.fee);
  const db = createAdminClient();
  const { data: existing } = await db
    .from("payment_links")
    .select("stripe_link_id, url, amount_cents, description")
    .eq("audit_id", audit.id)
    .eq("kind", "upsell")
    .eq("active", true);
  const cents = amount ? Math.round(amount * 100) : 0;
  const keep = (existing ?? []).find((l) => l.amount_cents === cents);
  for (const l of existing ?? []) if (l !== keep) await deactivatePaymentLink(l.stripe_link_id);
  if (!hours || !cents) return null;
  if (keep) return keep;
  const what = isBundleHours(hours)
    ? `${hours / UPSELL_BUNDLE.hours} x 10-hour bundle`
    : `${hours} hours at $${UPSELL_HOURLY_RATE}/hour`;
  return createPaymentLink({
    kind: "upsell",
    description: `OTC Setup - ${what}, audit fee credited (${audit.team_name || audit.name})`,
    amountCents: cents,
    auditId: audit.id,
  });
}

// Puts the current note (with the no-refund terms) on every active payment
// link, in place: the links keep their URLs. Returns how many were updated.
export async function refreshPaymentLinkTerms(): Promise<{ updated: number; failed: number }> {
  const stripe = getStripe();
  const db = createAdminClient();
  const { data: links } = await db.from("payment_links").select("stripe_link_id").eq("active", true);
  let updated = 0;
  let failed = 0;
  for (const l of links ?? []) {
    try {
      await stripe.paymentLinks.update(l.stripe_link_id, {
        custom_text: checkoutNote(`Thank you! Questions? Text ${AUDIT_TEXT_NUMBER}.`),
      });
      updated++;
    } catch (err) {
      console.error(`Couldn't update payment link ${l.stripe_link_id}:`, err);
      failed++;
    }
  }
  return { updated, failed };
}
