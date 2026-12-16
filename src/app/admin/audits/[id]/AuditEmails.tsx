"use client";

import { useState } from "react";
import { AUDIT_EMAILS, emailHtml, emailPlain, fillAuditEmail, type AuditEmailFields } from "@/lib/auditEmails";
import { EmailDraftLink } from "@/components/EmailDraftLink";

const BTN = "rounded-lg px-4 py-2 text-sm font-semibold";

// Pick an email template, Copy it (formatted, with the links on their
// words), then Send: that opens a new email in the default mail app with the
// to, cc (the team owner) and subject filled in, ready for the paste.
export function AuditEmails({ email, cc, fields }: { email: string; cc?: string | null; fields: AuditEmailFields }) {
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const template = AUDIT_EMAILS.find((t) => t.key === key);

  async function copy() {
    if (!template) return;
    const text = fillAuditEmail(template.body, fields);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([emailHtml(text)], { type: "text/html" }),
            "text/plain": new Blob([emailPlain(text)], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(emailPlain(text));
      }
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied(null), 2500);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={key}
        onChange={(e) => {
          setKey(e.target.value);
          setCopied(null);
        }}
        aria-label="Email template"
        className={`rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent ${
          key ? "text-ink" : "text-ink-faint"
        }`}
      >
        <option value="">Choose an email template&hellip;</option>
        {AUDIT_EMAILS.map((t) => (
          <option key={t.key} value={t.key} className="text-ink">
            {t.label}
          </option>
        ))}
      </select>
      {template ? (
        <>
          <button type="button" onClick={copy} className={`${BTN} border border-accent bg-surface text-accent`}>
            {copied === "yes" ? "Copied!" : copied === "failed" ? "Couldn't copy" : "Copy"}
          </button>
          <EmailDraftLink to={email} cc={cc} subject={fillAuditEmail(template.subject, fields)} className={`${BTN} bg-accent text-white`}>
            Send
          </EmailDraftLink>
        </>
      ) : (
        <>
          <span className={`${BTN} cursor-not-allowed border border-accent text-accent opacity-50`}>Copy</span>
          <span className={`${BTN} cursor-not-allowed bg-accent text-white opacity-50`}>Send</span>
        </>
      )}
    </div>
  );
}
