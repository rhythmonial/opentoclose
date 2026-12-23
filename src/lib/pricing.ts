// Plan prices in cents. The one plan is the Setup: a one-time setup, with a
// block of staff hours, plus the monthly access fee (a Stripe subscription
// that starts at checkout).
export const MONTHLY_FEE_CENTS = 11100;

// The Setup is for founding members (client_accounts.price_offer): $555 for
// the setup, plus the monthly fee.
export type PriceOffer = "founding";
export const FOUNDING_SETUP_CENTS = 55500;
export const PRICE_OFFER_LABELS: Record<PriceOffer, string> = {
  founding: "Founding member ($555 setup + $111/mo)",
};

export const PLAN_PRICES = {
  // `cents` is the one-time part.
  setup: { cents: FOUNDING_SETUP_CENTS, label: "Setup", hours: 10 },
} as const;

export type PlanKind = keyof typeof PLAN_PRICES;

export const DEFAULT_HOURLY_RATE = 125;

export const MAX_HOURLY_PURCHASE = 40;

export function formatDollars(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export const MONTHLY_FEE_LABEL = `${formatDollars(MONTHLY_FEE_CENTS)}/mo`;

// The engagement types' names with their prices.
export const ENGAGEMENT_LABELS: Record<string, string> = {
  free: "No plan",
  // The old monthly-only plan (no longer sold); accounts still on it keep it.
  diy: `Monthly access (${MONTHLY_FEE_LABEL})`,
  custom: "Setup",
};

export function stepPriceCents(hours: number, hourlyRate: number) {
  return Math.round(hours * hourlyRate * 100);
}
