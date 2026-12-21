import type { Metadata } from "next";
import { ServicePage } from "@/components/ServicePage";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

export const metadata: Metadata = {
  title: "Existing OTC Setup | OTC Setup with Josie",
  description: "Have us make the fixes from your Open to Close audit, so your account works the way it should.",
};

const CHECKS: [string, string][] = [
  ["Start with the Audit", "Your audit report lists every fix, in order of what matters most."],
  ["We Make the Fixes", "Fields, templates, intake forms, views, and settings cleaned up in your account."],
  ["Hours You Choose", "Pay by the hour, or save with a 10-hour bundle. Stop whenever the list is done."],
  ["Walkthrough Included", "A slideshow shows where each correction lives, so you know how it works."],
];

// The service for people who already have an Open to Close account: it
// starts with the audit, then we make the fixes by the hour.
export default function ExistingSetupPage() {
  return (
    <ServicePage
      eyebrow="Existing Open to Close Accounts"
      title="Existing OTC Setup"
      intro={[
        "Already have an Open to Close account that isn’t working the way you hoped? We’ll clean it up.",
        "It starts with the OTC Audit, so we both know exactly what needs to change.",
      ]}
      checks={CHECKS}
      terms={[
        [
          "Rate",
          `$${UPSELL_HOURLY_RATE} an hour, or a ${UPSELL_BUNDLE.hours}-hour bundle for $${UPSELL_BUNDLE.price.toLocaleString("en-US")}.`,
        ],
        ["Audit Credit", "The fee you paid for your audit is credited toward the work."],
        ["Next Step", "Request your audit below and we’ll take it from there."],
      ]}
      cta={{ href: "/audit", label: "Request an OTC Audit" }}
    />
  );
}
