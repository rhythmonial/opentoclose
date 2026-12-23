import "server-only";
import { getStripe } from "@/lib/stripe";
import { AUDIT_REF_PREFIX } from "@/lib/audits";
import { checkoutBranding, checkoutNote, invoiceCreation } from "@/lib/invoiceStyle";

// A Stripe Checkout for an audit request's fee ($55, or $29 for past clients) (as the app's other payments
// are made), back to the thank-you page once paid. null if Stripe can't be
// reached.
export async function auditCheckoutUrl(
  request: { id: string; fee: number },
  origin: string,
): Promise<string | null> {
  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      // No prefilled email (Stripe locks it): the invoice gets whoever pays.
      customer_creation: "always",
      name_collection: { business: { enabled: true, optional: true } },
      client_reference_id: `${AUDIT_REF_PREFIX}${request.id}`,
      metadata: { kind: "audit", audit_request_id: request.id },
      branding_settings: checkoutBranding(origin),
      custom_text: checkoutNote("", origin),
      invoice_creation: invoiceCreation({
        description: "OTC Audit: a full review of your Open to Close account, with a written report and a slideshow walkthrough.",
        kind: "audit",
      }),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: request.fee * 100,
            product_data: {
              name: "OTC Audit",
              images: [`${origin}/brand/logo-mark-dark.png`],
              description: "A full review of your Open to Close account: a written report and a slideshow walkthrough.",
            },
          },
        },
      ],
      success_url: `${origin}/audit/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/audit`,
    });
    return session.url;
  } catch (err) {
    console.error(`Audit checkout failed for ${request.id}:`, err);
    return null;
  }
}

// The link to send someone who requested but didn't pay: it opens a new
// checkout each time, so it doesn't expire.
export const auditPayLink = (origin: string, id: string) => `${origin}/audit/pay/${id}`;
