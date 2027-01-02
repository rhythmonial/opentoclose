import "server-only";

import { sendSesEmail, sesConfigured } from "@/lib/ses";

// The site's own notification emails (support questions, replies and the
// like), sent through Amazon SES like campaigns. Without the SES keys
// (e.g. local dev) messages are skipped, so the site keeps working.
const FROM_NAME = process.env.EMAIL_FROM_NAME ?? "OTC Setup with Josie";

export const SUPPORT_INBOX =
  process.env.SUPPORT_INBOX_EMAIL ?? "setup@tcoptimize.com";

export function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendEmail({
  to,
  subject,
  heading,
  body,
  ctaLabel,
  ctaUrl,
  links = [],
  bodyHtml,
}: {
  // The body already formatted (a canned response); body is its plain text.
  bodyHtml?: string;
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  // Extra links shown under the button (e.g. "Add to Google Calendar").
  links?: { label: string; url: string }[];
}) {
  if (!sesConfigured()) {
    console.warn(`Amazon SES not set up; skipped email "${subject}" to ${to}`);
    return;
  }

  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0d1f3c">
  <h2 style="color:#00275e;margin:0 0 12px">${escapeHtml(heading)}</h2>
  <div style="background:#e9eaec;border-radius:10px;padding:14px 16px;${bodyHtml ? "" : "white-space:pre-wrap;"}font-size:14px;line-height:1.5">${bodyHtml ?? escapeHtml(body)}</div>
  <p style="margin:20px 0">
    <a href="${ctaUrl}" style="background:#00275e;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold;font-size:14px">${escapeHtml(ctaLabel)}</a>
  </p>${links.length ? `
  <p style="margin:0 0 20px;font-size:13px">${links.map((l) => `<a href="${escapeHtml(l.url)}" style="color:#00275e;font-weight:bold">${escapeHtml(l.label)}</a>`).join(" &middot; ")}</p>` : ""}
  <p style="color:#597ea2;font-size:12px">TC Optimize &middot; Save Time, Make Cents</p>
</div>`;

  const res = await sendSesEmail({
    to,
    subject,
    html,
    text: `${heading}\n\n${body}\n\n${ctaLabel}: ${ctaUrl}${links.map((l) => `\n${l.label}: ${l.url}`).join("")}`,
    fromName: FROM_NAME,
  });
  if (!res.ok) console.error(`Email "${subject}" to ${to} failed: ${res.error}`);
}
