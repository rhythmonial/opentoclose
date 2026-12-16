import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { isBundleHours, UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";
import { checkoutBranding, checkoutNote, invoiceCreation } from "@/lib/invoiceStyle";
import { siteOrigin } from "@/lib/site-origin";

// The price boxes at the end of an audit's report and presentation: a
// fresh Stripe Checkout each time (so the link never expires), with the
// audit fee credited. ?plan=bundle is $999 per 10-hour bundle (choose how
// many); ?plan=hourly is $125 an hour (starting at the estimated hours).
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = await siteOrigin();
  const plan = new URL(request.url).searchParams.get("plan") === "hourly" ? "hourly" : "bundle";
  const fallback = NextResponse.redirect(`${origin}/audit/upsell/thanks?error=1`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fallback;
  const { data: a } = await createAdminClient()
    .from("audit_requests")
    .select("id, email, fee, upsell_hours, team_name, name")
    .eq("id", id)
    .maybeSingle();
  if (!a) return fallback;

  const hours = a.upsell_hours ? Number(a.upsell_hours) : null;
  const line: Stripe.Checkout.SessionCreateParams.LineItem =
    plan === "bundle"
      ? {
          price_data: {
            currency: "usd",
            unit_amount: UPSELL_BUNDLE.price * 100,
            product_data: {
              name: "OTC Setup: 10-Hour Bundle",
              description: "10 hours of 1-on-1 consulting and/or done-for-you Open to Close setup. Hours never expire.",
              images: [`${origin}/brand/logo-mark-dark.png`],
            },
          },
          quantity: isBundleHours(hours) && hours ? hours / UPSELL_BUNDLE.hours : 1,
          adjustable_quantity: { enabled: true, minimum: 1, maximum: 10 },
        }
      : {
          price_data: {
            currency: "usd",
            unit_amount: UPSELL_HOURLY_RATE * 100,
            product_data: {
              name: "OTC Setup: Pay as You Go (per hour)",
              description: "1-on-1 consulting and/or done-for-you Open to Close setup, billed by the hour.",
              images: [`${origin}/brand/logo-mark-dark.png`],
            },
          },
          quantity: hours && hours > 0 && !isBundleHours(hours) ? Math.max(1, Math.round(hours)) : 1,
          adjustable_quantity: { enabled: true, minimum: 1, maximum: 40 },
        };

  try {
    const stripe = getStripe();
    // The audit fee, credited once: a coupon for that amount (made once).
    const couponId = `audit-credit-${a.fee}`;
    try {
      await stripe.coupons.retrieve(couponId);
    } catch {
      await stripe.coupons.create({ id: couponId, amount_off: a.fee * 100, currency: "usd", duration: "once", name: "Audit fee credit" });
    }
    const metadata = { kind: "audit_upsell", audit_id: a.id, plan };
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      // No prefilled email: Stripe locks a prefilled one, and the invoice
      // should have whoever is actually paying (the owner or the audit contact).
      customer_creation: "always",
      name_collection: { business: { enabled: true, optional: true } },
      line_items: [line],
      discounts: [{ coupon: couponId }],
      metadata,
      invoice_creation: invoiceCreation({
        description: `OTC Setup: ${plan === "bundle" ? "10-hour bundle" : "pay as you go"}. Your $${a.fee} audit fee is credited.`,
        for: a.team_name || a.name,
        kind: "audit_upsell",
        auditId: a.id,
      }),
      branding_settings: checkoutBranding(origin),
      custom_text: checkoutNote(`Your $${a.fee} audit fee is already credited. Hours never expire.`),
      payment_intent_data: {
        description: `OTC Setup (${plan === "bundle" ? "10-hour bundle" : "hourly"}), audit fee credited - ${a.team_name || a.name}`,
        metadata,
      },
      success_url: `${origin}/audit/upsell/thanks`,
      cancel_url: `${origin}/audit/slides/${a.id}`,
    });
    return NextResponse.redirect(session.url ?? `${origin}/audit/upsell/thanks?error=1`, 303);
  } catch (err) {
    console.error(`Upsell checkout failed for audit ${id}:`, err);
    return fallback;
  }
}
