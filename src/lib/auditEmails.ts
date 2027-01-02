import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

// Emails to send an audit client from their audit page: pick one, and it
// opens as a Gmail draft with the to, subject and body filled in.
// {{fields}} are filled from the request; {{#no_login}}…{{/no_login}} only
// shows when there's no OTC login saved for them; [words]({{link}}) become a
// link on those words and **words** are bold when the email is copied; {{#upsell}}…{{/upsell}}
// only when there are upsell hours, {{#bundle}}…{{/bundle}} when they're in
// whole 10-hour bundles and {{#hourly}}…{{/hourly}} when they're not.
export const AUDIT_EMAILS = [
  {
    key: "payment_link",
    label: "Payment Link",
    subject: "OTC Audit Payment Link",
    body: `Hi again!

As promised, here's the [payment link]({{payment_link}}) to get started!

I'm looking forward to getting you going!`,
  },
  {
    key: "audit_booked",
    label: "Audit Booked",
    subject: "Your OTC Audit is booked for {{audit_date}}",
    body: `Hi {{greeting}}!

You're all set! Your OTC Audit is booked for {{audit_date}}, and you'll get your written report and slideshow walkthrough by {{report_due}}.
{{#no_login}}
If you chose to share your login directly, please text it to 813-906-6019 before your Audit Date:
"OTC Audit for {{name}} at {{team}} - username, password"
{{/no_login}}
I'm excited to dive in and help you get your account running smoothly!

Talk soon 🤗
Josie`,
  },
  {
    key: "send_report",
    label: "Send Report",
    subject: "Your OTC Audit Report is ready",
    body: `Hi {{greeting}}!

Your OTC Audit is complete! Here's your [OTC Audit Report]({{report_link}}) and [Presentation]({{video_link}}) showing where to find each correction in your account.

These will break down what to fix, work on, and improve across your whole account, from your settings and fields to your templates, intake forms, and views. Go through the presentation and use the report as a checklist.
{{#upsell}}
**Want me to make these updates for you?**

Based on what I found, I estimate about {{upsell_hours}} hours of work between 1-on-1 and implementation time.
{{#bundle}}
That's {{upsell_pricing}}, and your {{audit_fee}} audit fee is credited, so your total would be {{upsell_amount}}. Bundle hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services. You can [pay here]({{upsell_link}})!

Prefer to pay as you go? You can pay \${{hourly_rate}}/hour [here]({{hourly_link}}) instead. Just select the number of hours you'd like to start with, and we can go from there!
{{/bundle}}{{#hourly}}
At \${{hourly_rate}}/hour, with your {{audit_fee}} audit fee credited, your total would be {{upsell_amount}}. You can [pay here]({{upsell_link}})!

OTC setups are never really done. If you'd like to save {{bundle_savings}}, [purchase the 10-hour bundle for \${{bundle_price}}]({{bundle_link}}) instead. These hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services.
{{/hourly}}{{/upsell}}
Have questions? Just reply to this email.

Josie`,
  },
  {
    key: "updated_links",
    label: "Updated Payment Links",
    subject: "Updated payment links with your audit credit",
    body: `Hi {{greeting}}!

I wanted to send you updated payment links for the updates we discussed. These include the {{audit_fee}} credit for your OTC Audit, which is applied automatically at checkout.

**Pay as you go:** you can pay \${{hourly_rate}}/hour [here]({{hourly_link}}). Just select the number of hours you'd like to start with, and we can go from there!

**10-hour bundle:** you can purchase the 10-hour bundle for \${{bundle_price}} [here]({{bundle_link}}). Bundle hours are good for 12 months and can be used toward 1-on-1 consulting and/or done-for-you setup services.

If you've already paid, just let me know and I'll make sure your credit is applied.

Have questions? Just reply to this email.

Josie`,
  },
  {
    key: "setup_offer",
    label: "Setup Offer",
    subject: "Let's get your OTC updates done",
    body: `Hi {{greeting}}!

Now that you've had a chance to look through your audit, I'd love to take the updates off your plate.

Based on what I found, I estimate about {{upsell_hours}} hours of work. That's {{upsell_pricing}}, and your {{audit_fee}} audit fee is credited toward it, so your total would be {{upsell_amount}}.

Just reply "Let's do it" and I'll get you scheduled.

Josie`,
  },
  {
    key: "setup_follow_up",
    label: "Setup Follow-up",
    subject: "Following up on your OTC updates",
    body: `Hi {{greeting}}!

I wanted to follow up on your OTC Audit and see if you had any questions about the report or the updates.

Your $55 credit toward implementation is available through 12/31, and I'd be happy to walk you through what I'd tackle first.

Just reply here and we'll find a time.

Josie`,
  },
] as const;

export type AuditEmailFields = {
  name: string;
  // Who the Send Report email greets: "<owner first name> & Team" when a team
  // owner is assigned, otherwise the audit contact's first name.
  greeting: string;
  team: string;
  audit_date: string;
  report_due: string;
  payment_link: string;
  video_link: string;
  report_link: string;
  upsell_hours: string;
  upsell_amount: string;
  upsell_pricing: string;
  upsell_link: string;
  hourly_link: string;
  bundle_link: string;
  audit_fee: string;
  // Upsell hours set, and whether they're whole 10-hour bundles.
  has_upsell: boolean;
  is_bundle: boolean;
  // Whether an OTC login is saved for them.
  has_login: boolean;
};

export function fillAuditEmail(text: string, f: AuditEmailFields) {
  const values: Record<string, string> = {
    name: f.name,
    team: f.team,
    audit_date: f.audit_date,
    report_due: f.report_due,
    payment_link: f.payment_link,
    video_link: f.video_link,
    report_link: f.report_link,
    upsell_hours: f.upsell_hours,
    upsell_amount: f.upsell_amount,
    audit_fee: f.audit_fee,
    upsell_pricing: f.upsell_pricing,
    upsell_link: f.upsell_link,
    hourly_link: f.hourly_link,
    bundle_link: f.bundle_link,
    hourly_rate: String(UPSELL_HOURLY_RATE),
    bundle_price: String(UPSELL_BUNDLE.price),
    bundle_savings: `$${UPSELL_BUNDLE.hours * UPSELL_HOURLY_RATE - UPSELL_BUNDLE.price}`,
    first_name: f.name.trim().split(/\s+/)[0] ?? f.name,
    greeting: f.greeting,
  };
  return text
    .replace(/\{\{#no_login\}\}([\s\S]*?)\{\{\/no_login\}\}/g, (_all, inner: string) => (f.has_login ? "" : inner))
    .replace(/\{\{#upsell\}\}([\s\S]*?)\{\{\/upsell\}\}/g, (_all, inner: string) => (f.has_upsell ? inner : ""))
    .replace(/\{\{#bundle\}\}([\s\S]*?)\{\{\/bundle\}\}/g, (_all, inner: string) => (f.is_bundle ? inner : ""))
    .replace(/\{\{#hourly\}\}([\s\S]*?)\{\{\/hourly\}\}/g, (_all, inner: string) => (f.is_bundle ? "" : inner))
    .replace(/\{\{(\w+)\}\}/g, (all, key: string) => values[key] ?? all);
}

// The email as formatted text for pasting, from its markdown: **bold**,
// *italic*, [words](address) links, [words]{light} in the lighter blue,
// # / ## / ### headings, and - or 1. lists. Dark blue text, in the site's
// font or Verdana.
export type EmailFont = "site" | "verdana";
export const EMAIL_COLORS = { dark: "#00275e", light: "#597ea2" } as const;
const FONTS: Record<EmailFont, string> = {
  site: "font-family:'Josefin Sans',Verdana,Geneva,sans-serif;font-size:14px",
  verdana: "font-family:Verdana,Geneva,sans-serif;font-size:13px",
};
const LINK = /\[([^\]]+)\]\((\S+?)\)/g;
const INLINE =
  /\*\*(.+?)\*\*|\[([^\]]+)\]\((\S+?)\)|\[([^\]]+)\]\{(light|dark)\}|(?<![*\w])\*(?![\s*])(.+?)(?<![\s*])\*(?![*\w])|(?<![\w])_(?![\s_])(.+?)(?<![\s_])_(?![\w])/g;
const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_SIZE = ["20px", "17px", "15px"];
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// How many list lines come right before line i.
const countBack = (lines: string[], i: number, re: RegExp) => {
  let n = 0;
  while (i - n - 1 >= 0 && re.test(lines[i - n - 1])) n++;
  return n;
};

function inline(line: string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    out += esc(line.slice(last, m.index));
    if (m[1] !== undefined) out += `<b>${inline(m[1])}</b>`;
    else if (m[2] !== undefined)
      // A link that isn't made yet (still a [placeholder]) stays plain text.
      out += /^https?:\/\//.test(m[3]) ? `<a href="${esc(m[3])}" style="color:${EMAIL_COLORS.dark}">${inline(m[2])}</a>` : inline(m[2]);
    else if (m[4] !== undefined) out += `<span style="color:${EMAIL_COLORS[m[5] as "light" | "dark"]}">${inline(m[4])}</span>`;
    else out += `<i>${inline(m[6] ?? m[7])}</i>`;
    last = (m.index ?? 0) + m[0].length;
  }
  return out + esc(line.slice(last));
}

export function emailHtml(text: string, font: EmailFont | string = "verdana"): string {
  type Block = { html: string; gap: boolean };
  const blocks: Block[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let gap = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      gap = true;
      continue;
    }
    const h = line.match(HEADING);
    const listKind = BULLET.test(line) ? "ul" : NUMBERED.test(line) ? "ol" : null;
    if (h) {
      blocks.push({ html: `<div style="font-size:${HEADING_SIZE[h[1].length - 1]};font-weight:bold">${inline(h[2])}</div>`, gap });
    } else if (listKind) {
      const re = listKind === "ul" ? BULLET : NUMBERED;
      const items: string[] = [];
      while (i + 1 < lines.length && re.test(lines[i + 1])) i++;
      for (const l of lines.slice(i - countBack(lines, i, re), i + 1)) items.push(`<li>${inline(l.match(re)![1])}</li>`);
      blocks.push({ html: `<${listKind} style="margin:0;padding-left:24px">${items.join("")}</${listKind}>`, gap });
    } else {
      const para = [line];
      while (i + 1 < lines.length && lines[i + 1].trim() && !HEADING.test(lines[i + 1]) && !BULLET.test(lines[i + 1]) && !NUMBERED.test(lines[i + 1])) para.push(lines[++i]);
      blocks.push({ html: para.map(inline).join("<br>"), gap });
    }
    gap = false;
  }
  // Blank lines, not margins, between paragraphs: mail apps drop margins on
  // paste. Headings and lists are blocks, so they need no extra line.
  const html = blocks
    .map((b, n) => {
      if (n === 0) return b.html;
      const prevBlock = /^<(div|ul|ol)/.test(blocks[n - 1].html);
      const thisBlock = /^<(div|ul|ol)/.test(b.html);
      const sep = b.gap ? (prevBlock || thisBlock ? "<br>" : "<br><br>") : prevBlock || thisBlock ? "" : "<br>";
      return sep + b.html;
    })
    .join("");
  return `<div style="${FONTS[(font as EmailFont) in FONTS ? (font as EmailFont) : "verdana"]};line-height:1.5;color:${EMAIL_COLORS.dark}">${html}</div>`;
}

// The same email as plain text (for apps that don't take formatted text).
export const emailPlain = (text: string) =>
  text
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\{(?:light|dark)\}/g, "$1")
    .replace(LINK, (_all, words: string, url: string) => `${words} (${url})`)
    .replace(/(?<![*\w])\*(?![\s*])(.+?)(?<![\s*])\*(?![*\w])/g, "$1")
    .replace(/(?<![\w])_(?![\s_])(.+?)(?<![\s_])_(?![\w])/g, "$1");
