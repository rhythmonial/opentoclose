"use client";

import { EmailDraftLink } from "@/components/EmailDraftLink";
import { emailPlain } from "@/lib/auditEmails";
import { cannedValues, fillCanned } from "@/lib/cannedFill";

// For a request that isn't paid: an email with its payment link, using the
// Payment Link canned email (HQ > Emails), with the message filled in.
export function PayLink({
  link,
  email,
  cc,
  name,
  team,
  template,
}: {
  link: string;
  email: string;
  cc?: string | null;
  name: string;
  team: string;
  template: { subject: string; body: string };
}) {
  const values = { ...cannedValues({ name, email, team }), payment_link: link };
  return (
    <EmailDraftLink
      to={email}
      cc={cc}
      subject={fillCanned(template.subject, values)}
      body={emailPlain(fillCanned(template.body, values))}
      className="mt-1 inline-block text-sm font-semibold text-accent hover:underline"
    >
      Email payment link &#8599;
    </EmailDraftLink>
  );
}
