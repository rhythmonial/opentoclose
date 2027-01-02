import { emailPlain } from "@/lib/auditEmails";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

// Filling in a canned response (HQ > Emails) and opening it in the mail
// app. Safe to use in the browser.

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com").replace(/\/$/, "");
export const siteUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE}${path}`);

// The merge fields offered when writing one, by group. Links are inserted
// as linked words.
export const MERGE_FIELDS: { group: string; fields: { key: string; label: string }[] }[] = [
  {
    group: "Client",
    fields: [
      { key: "first_name", label: "First name" },
      { key: "name", label: "Full name" },
      { key: "greeting", label: "Greeting (first name, or owner & Team on audits)" },
      { key: "email", label: "Email" },
      { key: "team", label: "Business" },
    ],
  },
  {
    group: "Hours",
    fields: [
      { key: "hours_used", label: "Hours used" },
      { key: "hours_purchased", label: "Hours purchased" },
    ],
  },
  {
    group: "Audit",
    fields: [
      { key: "audit_date", label: "Audit date" },
      { key: "report_due", label: "Report due" },
      { key: "audit_fee", label: "Audit fee" },
      { key: "upsell_hours", label: "Estimated hours" },
      { key: "upsell_pricing", label: "Pricing" },
      { key: "upsell_amount", label: "Total after credit" },
      { key: "hourly_rate", label: "Hourly rate" },
      { key: "bundle_price", label: "Bundle price" },
      { key: "bundle_savings", label: "Bundle savings" },
    ],
  },
];

// Links filled in for each email, offered under Link.
export const MERGE_LINKS = [
  { key: "feedback_link", label: "Their feedback page" },
  { key: "portal_link", label: "Their portal" },
  { key: "payment_link", label: "Audit payment link" },
  { key: "report_link", label: "Audit report" },
  { key: "video_link", label: "Audit presentation" },
  { key: "upsell_link", label: "Setup pay link (audit)" },
  { key: "hourly_link", label: "Hourly pay link (audit)" },
  { key: "bundle_link", label: "Bundle pay link (audit)" },
];

// The fill-ins every canned response can use, for one person at one client.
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

// A mailto: link with everyone on it (links become "words (address)"). An
// empty body is left off, for pasting one in.
export function mailtoHref(to: string[], cc: string[], subject: string, body: string) {
  const list = (xs: string[]) => xs.filter(Boolean).map(encodeURIComponent).join(",");
  const text = emailPlain(body).replace(/\r?\n/g, "\r\n");
  const parts = [cc.length ? `cc=${list(cc)}` : "", `subject=${encodeURIComponent(subject)}`, text ? `body=${encodeURIComponent(text)}` : ""];
  return `mailto:${list(to)}?${parts.filter(Boolean).join("&")}`;
}
