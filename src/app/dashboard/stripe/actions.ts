"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createPaymentLink, deactivatePaymentLink, refreshPaymentLinkTerms } from "@/lib/paymentLinks";
import { createAdminClient } from "@/lib/supabase/admin";

type Result = { ok: boolean; error?: string; url?: string };

async function requireDev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? supabase : null;
}

// A new invoice link: a Stripe payment link for an amount, to paste into an
// email. "Let them choose how many" lets the payer change the quantity.
export async function createInvoiceLink(input: {
  description: string;
  amount: string;
  email: string;
  adjustable: boolean;
}): Promise<Result> {
  if (!(await requireDev())) return { ok: false, error: "Only staff can do that." };
  const description = input.description.trim();
  const amount = Number(input.amount.replace(/[$,\s]/g, ""));
  if (!description) return { ok: false, error: "Add a description (it's what they'll see when paying)." };
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return { ok: false, error: "Enter an amount between $1 and $50,000." };
  const email = input.email.trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That email doesn't look right." };
  try {
    const link = await createPaymentLink({
      kind: "manual",
      description,
      amountCents: Math.round(amount * 100),
      adjustable: input.adjustable ? { max: 99 } : null,
      email: email || null,
    });
    revalidatePath("/dashboard/stripe");
    return { ok: true, url: link.url };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Stripe couldn't make the link." };
  }
}

// Turns a link off: it stops taking payments.
export async function turnOffInvoiceLink(stripeLinkId: string): Promise<Result> {
  if (!(await requireDev())) return { ok: false, error: "Only staff can do that." };
  if (!/^plink_[A-Za-z0-9]+$/.test(stripeLinkId)) return { ok: false, error: "Unknown link." };
  await deactivatePaymentLink(stripeLinkId);
  revalidatePath("/dashboard/stripe");
  return { ok: true };
}

// Removes a turned-off link from the list. Stripe keeps its own record; a
// link that still takes payments has to be turned off first.
export async function deleteInvoiceLink(stripeLinkId: string): Promise<Result> {
  if (!(await requireDev())) return { ok: false, error: "Only staff can do that." };
  if (!/^plink_[A-Za-z0-9]+$/.test(stripeLinkId)) return { ok: false, error: "Unknown link." };
  const db = createAdminClient();
  const { data: link } = await db.from("payment_links").select("active").eq("stripe_link_id", stripeLinkId).maybeSingle();
  if (!link) return { ok: false, error: "That link is already gone." };
  if (link.active) return { ok: false, error: "Turn the link off before deleting it." };
  const { error } = await db.from("payment_links").delete().eq("stripe_link_id", stripeLinkId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/stripe");
  return { ok: true };
}

// Adds the no-refund terms to every active payment link (same URLs).
export async function refreshLinkTerms(): Promise<{ ok: boolean; error?: string; message?: string }> {
  if (!(await requireDev())) return { ok: false, error: "Only staff can do that." };
  try {
    const { updated, failed } = await refreshPaymentLinkTerms();
    return {
      ok: failed === 0,
      message: `Updated ${updated} link${updated === 1 ? "" : "s"}.`,
      error: failed ? `${failed} couldn't be updated (see the logs).` : undefined,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Stripe couldn't be reached." };
  }
}
