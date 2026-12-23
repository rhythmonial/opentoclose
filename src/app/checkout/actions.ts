"use server";

import { UPSELL_BUNDLE } from "@/lib/audits";
import { checkoutNote } from "@/lib/invoiceStyle";

import { redirect } from "next/navigation";
import type Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { getHourlyRate } from "@/lib/hourlyRate";
import { siteOrigin } from "@/lib/site-origin";
import {
  MAX_HOURLY_PURCHASE,
  FOUNDING_SETUP_CENTS,
  formatDollars,
  MONTHLY_FEE_CENTS,
  PLAN_PRICES,
  stepPriceCents,
  type PlanKind,
} from "@/lib/pricing";
import { accountSubscription, monthlyLineItem } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";
import { freeMonthStatus } from "@/lib/coupons";
import { progressOwnerId } from "@/lib/accountOwner";

async function requireClient(returnTo: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, client_accounts(comped)")
    .eq("id", user.id)
    .single();

  if (profile?.role === "dev" || profile?.role === "dev_admin") {
    redirect(
      `${returnTo}?error=${encodeURIComponent("Payments are turned off for staff and sandboxes.")}`,
    );
  }
  // Accounts given their plan at no charge are never billed.
  if (profile?.client_accounts?.comped) {
    redirect(`${returnTo}?error=${encodeURIComponent("This is a demo account, so there's nothing to pay.")}`);
  }

  // Plans, hours and steps belong to the whole account: record them under
  // the owner, so the account gets them whoever pays.
  const ownerId = await progressOwnerId(supabase, user.id);
  return { supabase, user, ownerId };
}

async function openCheckout(
  returnTo: string,
  params: Stripe.Checkout.SessionCreateParams,
) {
  let url: string | null = null;
  // Every checkout carries the no-refund terms under the pay button.
  const origin = await siteOrigin();
  const submit = params.custom_text?.submit;
  params.custom_text = checkoutNote(submit && typeof submit === "object" ? submit.message : "", origin);
  try {
    const session = await getStripe().checkout.sessions.create(params);
    url = session.url;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Checkout failed.";
    redirect(`${returnTo}?error=${encodeURIComponent(message)}`);
  }
  if (!url) {
    redirect(`${returnTo}?error=${encodeURIComponent("Checkout failed.")}`);
  }
  redirect(url);
}

// Starts paying for the Setup: the one-time setup plus the monthly access
// fee, a subscription that starts now (so access is paid for however long
// the setup takes). An account already paying monthly only pays the
// one-time setup.
export async function startPlanCheckout(formData: FormData) {
  const plan: PlanKind = "setup";
  const returnTo = String(formData.get("return_to") ?? "/home");

  const { supabase, user, ownerId } = await requireClient(returnTo);
  const { data: profile } = await supabase
    .from("profiles")
    .select("client_account_id")
    .eq("id", user.id)
    .single();
  const accountId = profile?.client_account_id ?? null;
  const { live, customerId } = accountId
    ? await accountSubscription(createAdminClient(), accountId)
    : { live: null, customerId: null };

  // Subscribing during a coupon's free month: billing starts when it ends
  // (Stripe needs a trial to end at least two days out).
  const freeUntil =
    accountId && !live ? (await freeMonthStatus(accountId)).activeUntil : null;
  const trialEnd =
    freeUntil && new Date(freeUntil).getTime() - Date.now() > 2 * 86400000
      ? Math.floor(new Date(freeUntil).getTime() / 1000)
      : null;

  const price = PLAN_PRICES[plan];
  const origin = await siteOrigin();
  // The Setup is for founding members only (staff mark an account's
  // pricing on its client page).
  const { data: account } = accountId
    ? await supabase.from("client_accounts").select("price_offer").eq("id", accountId).maybeSingle()
    : { data: null };
  if (account?.price_offer !== "founding") {
    redirect(
      `${returnTo}?error=${encodeURIComponent("The Setup is open to founding members for now. We'll be in touch.")}`,
    );
  }
  const monthlyCents = MONTHLY_FEE_CENTS;
  const setupCents = FOUNDING_SETUP_CENTS;
  const setupItem: Stripe.Checkout.SessionCreateParams.LineItem = {
    quantity: 1,
    price_data: {
      currency: "usd",
      unit_amount: setupCents,
      product_data: {
        name: `OTC ${price.label}`,
        description: `Josie's team builds your Open to Close setup (${price.hours}-hour bundle).`,
      },
    },
  };
  const metadata = { kind: plan, client_id: ownerId };
  const customer = customerId ? { customer: customerId } : { customer_email: user.email };

  await openCheckout(returnTo, {
    ...(live
      ? // Already paying monthly: just the one-time setup.
        { mode: "payment" as const, line_items: [setupItem] }
      : {
          mode: "subscription" as const,
          line_items:
            [setupItem, monthlyLineItem(monthlyCents)],
          subscription_data: {
            metadata: { client_id: ownerId, client_account_id: accountId ?? "" },
            ...(trialEnd ? { trial_end: trialEnd } : {}),
          },
        }),
    ...customer,
    client_reference_id: user.id,
    metadata,
    ...(live
      ? {}
      : {
          custom_text: {
            submit: {
              message: `Your ${formatDollars(monthlyCents)}/mo monthly access renews automatically each month until you cancel it from your profile.`,
            },
          },
        }),
    // Back to their setup checklist, with a "payment received" message.
    success_url: `${origin}/portal?paid=${plan}`,
    cancel_url: `${origin}${returnTo}`,
  });
}

// Buys more setup hours at the hourly rate. They're added to the account's hours when paid.
export async function startHoursCheckout(formData: FormData) {
  // Back to the profile, or the lesson they bought hours from.
  const asked = String(formData.get("return_to") ?? "");
  const returnTo =
    /^\/lesson\/[0-9a-f-]{36}$/i.test(asked) || asked === "/portal" ? asked : "/profile";
  const anchor = returnTo === "/profile" ? "#hours" : "";
  const { supabase, user, ownerId } = await requireClient(returnTo);

  // The 10-hour bundle, or hours at the hourly rate.
  const bundle = formData.get("bundle") === "1";
  const hours = bundle ? UPSELL_BUNDLE.hours : Math.trunc(Number(formData.get("hours")));
  if (!Number.isFinite(hours) || hours < 1 || hours > MAX_HOURLY_PURCHASE) {
    redirect(
      `${returnTo}?hours_error=${encodeURIComponent(`Choose between 1 and ${MAX_HOURLY_PURCHASE} hours.`)}${anchor}`,
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("client_account_id")
    .eq("id", user.id)
    .single();
  const { customerId } = profile?.client_account_id
    ? await accountSubscription(createAdminClient(), profile.client_account_id)
    : { customerId: null };
  const rate = await getHourlyRate();
  const origin = await siteOrigin();

  await openCheckout(returnTo, {
    mode: "payment",
    ...(customerId ? { customer: customerId } : { customer_email: user.email }),
    client_reference_id: user.id,
    line_items: [
      bundle
        ? {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: UPSELL_BUNDLE.price * 100,
              product_data: {
                name: `${UPSELL_BUNDLE.hours}-hour setup bundle`,
                description: `${UPSELL_BUNDLE.hours} setup hours with Josie's team.`,
              },
            },
          }
        : {
            quantity: hours,
            price_data: {
              currency: "usd",
              unit_amount: Math.round(rate * 100),
              product_data: {
                name: "Setup hours",
                description: `Setup hours with Josie's team at $${rate}/hr.`,
              },
            },
          },
    ],
    metadata: { kind: "hours", client_id: ownerId, hours: String(hours) },
    success_url: `${origin}${returnTo}?hours=purchased${anchor}`,
    cancel_url: `${origin}${returnTo}${anchor}`,
  });
}

export async function startStepCheckout(formData: FormData) {
  const stepId = String(formData.get("step_id") ?? "");
  const returnTo = `/lesson/${stepId}`;

  const { supabase, user, ownerId } = await requireClient(returnTo);

  const { data: step } = await supabase
    .from("setup_steps")
    .select("id, title, estimated_hours, completed_by")
    .eq("id", stepId)
    .single();

  const hours = Number(step?.estimated_hours ?? 0);
  if (!step || hours <= 0 || step.completed_by === "staff") {
    redirect(
      `${returnTo}?error=${encodeURIComponent("This step isn't available to purchase.")}`,
    );
  }

  const rate = await getHourlyRate();
  const origin = await siteOrigin();

  await openCheckout(returnTo, {
    mode: "payment",
    customer_email: user.email,
    client_reference_id: user.id,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: stepPriceCents(hours, rate),
          product_data: {
            name: `Done-for-you: ${step.title}`,
            description: `${hours} hour${hours === 1 ? "" : "s"} at $${rate}/hr`,
          },
        },
      },
    ],
    metadata: {
      kind: "step",
      client_id: ownerId,
      step_id: step.id,
      hours: String(hours),
    },
    success_url: `${origin}${returnTo}?paid=1`,
    cancel_url: `${origin}${returnTo}`,
  });
}
