import type Stripe from "stripe";
import { AUDIT_TEXT_NUMBER } from "@/lib/audits";

// How the invoices (and receipts) Stripe makes for a payment look: a real
// invoice PDF with the business's details, who it's for, and a footer,
// instead of Stripe's bare receipt. Shared by every one-time checkout.
const FOOTER = `Rhythmonial, LLC, doing business as OTC Setup with Josie. Questions? Text ${AUDIT_TEXT_NUMBER}. Thank you!`;

export function invoiceCreation(opts: { description: string; for?: string; kind: string; auditId?: string | null }) {
  const metadata: Record<string, string> = { kind: opts.kind };
  if (opts.auditId) metadata.audit_id = opts.auditId;
  const custom_fields = opts.for ? [{ name: "Prepared for", value: opts.for.slice(0, 30) }] : undefined;
  return {
    enabled: true,
    invoice_data: {
      description: opts.description.slice(0, 500),
      footer: FOOTER,
      metadata,
      ...(custom_fields ? { custom_fields } : {}),
    },
  } satisfies Stripe.Checkout.SessionCreateParams.InvoiceCreation;
}

// The note under the pay button, with our no-refund terms after it (paying
// means agreeing to them).
export const TERMS_NOTE = "All sales are final (no refunds), and hours expire 12 months after purchase. By paying, you agree to our Terms of Service:";
export const checkoutNote = (text: string, origin = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com") => ({
  submit: { message: `${text ? `${text} ` : ""}${TERMS_NOTE} ${origin.replace(/\/$/, "")}/terms` },
});

// The checkout page's look: a navy panel with the logo, a gold pay button
// and rounded corners, instead of Stripe's plain white page. (Payment links
// can't set this; they use the brand settings in the Stripe dashboard.)
export const checkoutBranding = (origin: string) =>
  ({
    display_name: "OTC Setup with Josie",
    background_color: "#00275E",
    button_color: "#FEB729",
    border_style: "rounded",
    font_family: "inter",
    logo: { type: "url", url: `${origin}/brand/logo-mark-dark.png` },
    icon: { type: "url", url: `${origin}/brand/logo-mark-dark.png` },
  }) satisfies Stripe.Checkout.SessionCreateParams.BrandingSettings;
