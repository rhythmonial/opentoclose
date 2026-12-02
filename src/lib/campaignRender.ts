// Builds a campaign email for one person: merge fields filled in, the
// body in the branded layout (or Josie's own HTML), the required footer
// (business address and unsubscribe link) and a plain-text version.
// Used on the server to send and in the browser to preview.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://otcsetup.vercel.app";
export const CAMPAIGN_FROM_NAME = "Josie Cruz";
export const CAMPAIGN_FROM_EMAIL = "setup@tcoptimize.com";
export const CAMPAIGN_BUSINESS = "Rhythmonial, LLC (formerly TC Optimize)";
export const CAMPAIGN_ADDRESS = "2813 State 590, Clearwater, FL 33759";

export const MERGE_FIELDS = [
  ["{{first_name|there}}", "First name (\"there\" if blank)"],
  ["{{last_name}}", "Last name"],
  ["{{name}}", "Full name"],
  ["{{company}}", "Company / team"],
  ["{{email}}", "Email"],
] as const;

export type CampaignContent = { subject: string; preview_text: string; format: string; body: string };
export type Recipient = { email: string; first_name: string | null; last_name: string | null; company: string | null };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// {{first_name}}, {{first_name|fallback}}, …
export function fillMerge(text: string, r: Recipient, escape = false) {
  const values: Record<string, string> = {
    first_name: r.first_name ?? "",
    last_name: r.last_name ?? "",
    name: [r.first_name, r.last_name].filter(Boolean).join(" "),
    company: r.company ?? "",
    email: r.email,
  };
  return text.replace(/\{\{\s*(\w+)\s*(?:\|([^}]*))?\}\}/g, (all, key: string, fallback?: string) => {
    if (key === "unsubscribe_url") return all;
    if (!(key in values)) return all;
    const v = values[key] || (fallback ?? "").trim();
    return escape ? esc(v) : v;
  });
}

const safeUrl = (u: string) => (/^(https?:|mailto:|tel:)/i.test(u.trim()) ? u.trim() : "#");

// **bold**, *italic*, [text](url) on escaped text.
function inline(s: string) {
  return s
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t: string, u: string) => `<a href="${safeUrl(u)}" style="color:#00275e;text-decoration:underline">${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>");
}

// The simple format: paragraphs, - bullets, # headings and button lines
// ([button: Book Your Audit](https://…)).
export function markdownToHtml(md: string) {
  const blocks = md.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return blocks
    .map((block) => {
      const b = block.trim();
      if (!b) return "";
      const button = b.match(/^\[button:\s*([^\]]+)\]\(([^)\s]+)\)$/i);
      if (button)
        return `<p style="margin:24px 0"><a href="${safeUrl(button[2])}" style="display:inline-block;background:#00275e;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;font-size:15px">${esc(button[1].trim())}</a></p>`;
      const heading = b.match(/^(#{1,3})\s+(.*)$/);
      if (heading && !b.includes("\n")) {
        const size = heading[1].length === 1 ? 22 : heading[1].length === 2 ? 18 : 16;
        return `<p style="margin:20px 0 8px;font-size:${size}px;font-weight:bold;color:#00275e">${inline(esc(heading[2]))}</p>`;
      }
      const lines = b.split("\n");
      if (lines.every((l) => /^\s*([-*•✓]|\d+[.)])\s+/.test(l))) {
        const items = lines.map((l) => {
          const m = l.match(/^\s*([-*•✓]|\d+[.)])\s+(.*)$/)!;
          const mark = m[1] === "✓" ? "&#10003;" : /\d/.test(m[1]) ? esc(m[1]) : "&bull;";
          return `<tr><td style="vertical-align:top;padding:2px 8px 2px 0;color:#00275e;font-weight:bold">${mark}</td><td style="padding:2px 0">${inline(esc(m[2]))}</td></tr>`;
        });
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${items.join("")}</table>`;
      }
      return `<p style="margin:0 0 16px">${lines.map((l) => inline(esc(l))).join("<br>")}</p>`;
    })
    .join("\n");
}

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, u: string, t: string) => `${t.replace(/<[^>]+>/g, "")} (${u})`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|tr|li|table)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function markdownToText(md: string) {
  return md
    .replace(/^\[button:\s*([^\]]+)\]\(([^)\s]+)\)$/gim, "$1: $2")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,3}\s+/gm, "");
}

function footerHtml(unsubscribeUrl: string) {
  return `<p style="margin:0;font-size:12px;line-height:1.6;color:#597ea2">${esc(CAMPAIGN_BUSINESS)}<br>${esc(CAMPAIGN_ADDRESS)}<br>You're getting this because you've worked with or signed up with OTC Setup with Josie. <a href="${unsubscribeUrl}" style="color:#597ea2;text-decoration:underline">Unsubscribe</a></p>`;
}

export function renderCampaign(c: CampaignContent, r: Recipient, unsubscribeUrl: string) {
  const subject = fillMerge(c.subject, r).trim() || "(no subject)";
  const preview = fillMerge(c.preview_text, r).trim();
  const preheader = preview
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>`
    : "";
  let html: string;
  let text: string;
  if (c.format === "html") {
    let body = fillMerge(c.body, r, true).replace(/\{\{\s*unsubscribe_url\s*\}\}/g, unsubscribeUrl);
    const footer = `<div style="max-width:600px;margin:24px auto 0;padding:16px 24px;font-family:Arial,sans-serif;text-align:center">${footerHtml(unsubscribeUrl)}</div>`;
    body = /<body[^>]*>/i.test(body) ? body.replace(/<body([^>]*)>/i, `<body$1>${preheader}`) : preheader + body;
    html = /<\/body>/i.test(body) ? body.replace(/<\/body>/i, `${footer}</body>`) : body + footer;
    text = htmlToText(html);
  } else {
    const body = markdownToHtml(fillMerge(c.body, r));
    html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f7">${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px">
<tr><td style="padding:22px 28px 6px;border-bottom:3px solid #00275e"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="${SITE_URL}/brand/logo-mark.png" width="36" height="36" alt="" style="display:block;border:0"></td>
<td style="font-family:Arial,sans-serif;font-size:18px;font-weight:bold;color:#00275e;padding-bottom:16px;padding-top:16px">OTC Setup with Josie</td></tr></table></td></tr>
<tr><td style="padding:24px 28px 8px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0d1f3c">${body}</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e6ea;font-family:Arial,sans-serif">${footerHtml(unsubscribeUrl)}</td></tr>
</table></td></tr></table></body></html>`;
    text = `${markdownToText(fillMerge(c.body, r)).trim()}\n\n--\n${CAMPAIGN_BUSINESS}\n${CAMPAIGN_ADDRESS}\nUnsubscribe: ${unsubscribeUrl}`;
  }
  return { subject, html, text };
}

export const unsubscribeUrl = (token: string) => `${SITE_URL}/unsubscribe/${token}`;
export const oneClickUrl = (token: string) => `${SITE_URL}/api/unsubscribe/${token}`;
