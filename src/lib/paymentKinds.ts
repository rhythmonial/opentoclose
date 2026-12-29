// What a contact payment was for (contact_payments.kind), as a label and a
// revenue group.
export const PAYMENT_KIND_LABELS: Record<string, string> = {
  audit: "OTC Audit",
  audit_upsell: "Audit upsell",
  payment_link: "Payment link",
  hours: "Setup hours",
  step: "Lesson set up",
  setup: "Setup plan",
  renewal: "Monthly renewal",
  past_setup: "Past OTC Setup",
  past_membership: "Past Membership",
};
export const paymentKindLabel = (kind: string) => PAYMENT_KIND_LABELS[kind] ?? (kind ? kind : "Other");

export const REVENUE_GROUPS = ["Audits", "Setups & hours", "Monthly access", "Past OTC Setups", "Past Memberships", "Other"] as const;
export type RevenueGroup = (typeof REVENUE_GROUPS)[number];
export function revenueGroup(kind: string): RevenueGroup {
  if (kind === "audit") return "Audits";
  if (["audit_upsell", "payment_link", "hours", "step", "setup"].includes(kind)) return "Setups & hours";
  if (kind === "renewal") return "Monthly access";
  if (kind === "past_setup") return "Past OTC Setups";
  if (kind === "past_membership") return "Past Memberships";
  return "Other";
}
// Payments from before the site have no real date.
export const isPast = (kind: string) => kind.startsWith("past_");
