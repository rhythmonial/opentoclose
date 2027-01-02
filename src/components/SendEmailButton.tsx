"use client";

import { useState } from "react";
import { emailHtml, emailPlain } from "@/lib/auditEmails";
import { mailtoHref } from "@/lib/cannedFill";

// True when the email has linked words or bold, which a mail app can't take
// from a link: those are copied for pasting instead.
export const hasFormatting = (body: string) => /\*\*.+?\*\*|\[[^\]]+\]\([^)]+\)/.test(body);

// Opens the email in your email app with the To, Cc and subject filled in.
// A plain email goes in whole; one with linked words or bold is copied
// first (formatted) so you paste it in with the links on their words.
export function SendEmailButton({
  to,
  cc,
  subject,
  body,
  className,
  title,
  children,
}: {
  title?: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [note, setNote] = useState<string | null>(null);

  async function send() {
    if (!hasFormatting(body)) {
      window.location.href = mailtoHref(to, cc, subject, body);
      return;
    }
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([emailHtml(body)], { type: "text/html" }),
            "text/plain": new Blob([emailPlain(body)], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(emailPlain(body));
      }
      setNote("Copied. Paste it into the email.");
      window.location.href = mailtoHref(to, cc, subject, "");
    } catch {
      // Couldn't copy: send it whole, with links as "words (address)".
      setNote(null);
      window.location.href = mailtoHref(to, cc, subject, body);
    }
    window.setTimeout(() => setNote(null), 6000);
  }

  return (
    <span className="relative inline-flex flex-col items-end">
      <button type="button" onClick={send} title={title} aria-label={title} className={className}>
        {children}
      </button>
      {note && (
        <span role="status" className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded-md bg-navy px-2 py-1 text-[11px] font-semibold text-white shadow">
          {note}
        </span>
      )}
    </span>
  );
}
