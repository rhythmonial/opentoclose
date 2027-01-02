import { emailHtml, emailPlain } from "@/lib/auditEmails";

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Parts = { subject: string; heading: string; body: string; ctaLabel: string; ctaUrl: string };

// Fill-ins used in a link's address go in as they are; everything else is
// put in after the formatting, so what people typed stays plain text.
const isUrlField = (k: string) => k === "link" || k.endsWith("_link") || k.endsWith("_url");
const MARK = "\u0001";

function fill(text: string, values: Record<string, string>, tokens?: string[]) {
  return text
    .replace(/\{\{[#/][a-z_]+\}\}\n?/g, "")
    .replace(/\{\{([a-z_]+)\}\}/g, (_all, k: string) => {
      const v = values[k] ?? "";
      if (!tokens || !v || isUrlField(k)) return v;
      tokens.push(v);
      return `${MARK}${tokens.length - 1}${MARK}`;
    });
}
const tidy = (t: string) => t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

// A canned response made into an automatic email's parts: the first line is
// the heading, a link on its own last line is the button, the rest the body
// (formatted, with what was filled in kept as plain text).
export function renderCanned(row: { subject: string; body: string; font: string }, values: Record<string, string>, fallback: Parts) {
  const lines = row.body.replace(/\r/g, "").split("\n");
  // The heading: the first line with words on it.
  const first = lines.findIndex((l) => l.trim());
  const heading = tidy(fill(lines[first].replace(/^#{1,3}\s+/, ""), values)) || fallback.heading;
  let rest = lines.slice(first + 1);
  // The button: a link on its own last line.
  let ctaLabel = fallback.ctaLabel;
  let ctaUrl = fallback.ctaUrl;
  const lastAt = rest.map((l) => l.trim()).findLastIndex(Boolean);
  const button = lastAt >= 0 ? rest[lastAt].trim().match(/^\[([^\]]+)\]\((\S+)\)$/) : null;
  if (button) {
    ctaLabel = tidy(fill(button[1], values)) || ctaLabel;
    const url = fill(button[2], values).trim();
    if (/^https?:\/\//.test(url)) ctaUrl = url;
    rest = rest.slice(0, lastAt);
  }
  const bodyText = rest.join("\n");
  const tokens: string[] = [];
  const marked = tidy(fill(bodyText, values, tokens));
  const bodyHtml = emailHtml(marked, row.font).replace(new RegExp(`${MARK}(\\d+)${MARK}`, "g"), (_all, i: string) =>
    escapeHtml(tokens[Number(i)] ?? "").replace(/\n/g, "<br>"),
  );
  return {
    subject: tidy(fill(row.subject, values)).replace(/\s+/g, " ") || fallback.subject,
    heading,
    body: emailPlain(tidy(fill(bodyText, values))),
    bodyHtml,
    ctaLabel,
    ctaUrl,
  };
}
