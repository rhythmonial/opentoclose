import type { Metadata } from "next";
import { ServicePage } from "@/components/ServicePage";
import { FOUNDING_SETUP_CENTS } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "New OTC Setup | OTC Setup with Josie",
  description: "Start your brand-new Open to Close account the right way, set up with Josie from day one.",
};

const CHECKS: [string, string][] = [
  ["Account & Team", "Your plan, team, and account details set up the way you work."],
  ["Fields & Intake Forms", "Intake forms and fields built around your transactions, in the right order."],
  ["Contract Documents", "Your state association and brokerage forms prepared with their fields mapped."],
  ["Templates", "Email, task, and document templates with the merge fields already in place."],
  ["Workflows", "Task and date workflows so every file moves the same way."],
  ["Guided Lessons", "Step-by-step lessons for each part, with Josie there to answer questions."],
];

// The brand-new account service (founding members): what it covers and
// the price, then where to apply.
export default function NewSetupPage() {
  const setup = (FOUNDING_SETUP_CENTS / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  return (
    <ServicePage
      eyebrow="Founding Member Offer"
      title="New OTC Setup"
      intro={[
        "Build your brand-new Open to Close account the right way from the start, instead of fixing it later.",
        "From someone who’s set up almost 300 Open to Close accounts over 5 years and trained 2,000+ people.",
      ]}
      checks={CHECKS}
      terms={[
        ["Founding Price", `${setup} one-time setup, then $111 a month.`],
        ["Who it’s for", "Brand-new Open to Close accounts only. Already have an account? See the Existing OTC Setup."],
        ["Next Step", "Apply below. We review every application and reach out by email."],
      ]}
      cta={{ href: "/founding", label: "Apply for a founding spot" }}
    />
  );
}
