"use client";

import { useState } from "react";
import { emailHtml, emailPlain } from "@/lib/auditEmails";
import { mailtoHref } from "@/lib/cannedFill";

// Copies the email, formatted (its font, colors, headings and linked words),
// and opens your email app with the To, Cc and subject filled in, to paste it
// in. If it can't be copied, the email goes in whole as plain text.
export function SendEmailButton({
  to,
  cc,
  subject,
  body,
  className,
  title,
  font = "site",
  children,
}: {
  title?: string;
  font?: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [note, setNote] = useState<string | null>(null);

  async function send() {
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([emailHtml(body, font)], { type: "text/html" }),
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
