import { redirect } from "next/navigation";

// Deliverables now live in Clients > Offboarding.
export default function Page() {
  redirect("/dashboard/setups?view=deliverables");
}
