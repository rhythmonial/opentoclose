"use client";

// A link that drafts an email in the browser's default mail app (a mailto:
// link), with the to, cc, subject and body filled in.
export function EmailDraftLink({
  to,
  cc,
  subject,
  body,
  className,
  children,
}: {
  to: string;
  // Copied on the email (the team owner), if any.
  cc?: string | null;
  subject: string;
  // Left out when the body is pasted in instead.
  body?: string;
  className?: string;
  children: React.ReactNode;
}) {
  // Line breaks need the CRLF form for mail apps to keep them.
  const text = (body ?? "").replace(/\r?\n/g, "\r\n");
  const mailto = `mailto:${encodeURIComponent(to)}?${cc ? `cc=${encodeURIComponent(cc)}&` : ""}subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(text)}` : ""}`;
  return (
    <a href={mailto} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
