import { redirect } from "next/navigation";

// Onboarding lives on each client's page now (Setup details).
export default function OnboardingPage() {
  redirect("/dashboard/setups");
}
