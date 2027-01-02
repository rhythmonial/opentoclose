import { redirect } from "next/navigation";

// Feedback now live in Clients > Offboarding.
export default function Page() {
  redirect("/dashboard/offboarding?view=feedback");
}
