import { emailPlain } from "@/lib/auditEmails";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

// Filling in a canned email (HQ > Emails) and opening it in the mail app.
// Safe to use in the browser.

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com").replace(/\/$/, "");

// The fill-ins every canned email can use, for one person at one client.
export function cannedValues(v: { name?: string; email?: string; team?: string; hours_used?: string; hours_purchased?: string }) {
  const first = (v.name ?? "").trim().split(/\s+/)[0] ?? "";
  const values: Record<string, string> = {
    first_name: first,
    greeting: first,
    name: v.name ?? "",
    email: v.email ?? "",
    team: v.team ?? "",
    hours_used: v.hours_used ?? "",
    hours_purchased: v.hours_purchased ?? "",
    feedback_link: `${SITE}/portal/feedback`,
    portal_link: `${SITE}/portal`,
    hourly_rate: String(UPSELL_HOURLY_RATE),
    bundle_price: String(UPSELL_BUNDLE.price),
    bundle_savings: `$${UPSELL_BUNDLE.hours * UPSELL_HOURLY_RATE - UPSELL_BUNDLE.price}`,
  };
  return values;
}

// {{fields}} we know are filled in; the rest show as [field] to fill in by
// hand. {{#block}} markers are dropped and their text kept.
export function fillCanned(text: string, values: Record<string, string>) {
  return text
    .replace(/\{\{[#/][a-z_]+\}\}\n?/g, "")
    .replace(/\{\{([a-z_]+)\}\}/g, (_all, k: string) => values[k] || `[${k.replace(/_/g, " ")}]`);
}

// A mailto: link with everyone on it (links become "words (address)").
export function mailtoHref(to: string[], cc: string[], subject: string, body: string) {
  const list = (xs: string[]) => xs.filter(Boolean).map(encodeURIComponent).join(",");
  const text = emailPlain(body).replace(/\r?\n/g, "\r\n");
  const parts = [cc.length ? `cc=${list(cc)}` : "", `subject=${encodeURIComponent(subject)}`, `body=${encodeURIComponent(text)}`];
  return `mailto:${list(to)}?${parts.filter(Boolean).join("&")}`;
}
