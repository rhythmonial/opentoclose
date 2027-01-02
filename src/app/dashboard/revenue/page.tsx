import { redirect } from "next/navigation";

// Revenue is a tab of Finance > Tracking now.
export default function RevenuePage() {
  redirect("/dashboard/tracking?view=revenue");
}
