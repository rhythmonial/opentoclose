import { redirect } from "next/navigation";

// Stripe's invoice links and charges now live in Finance > Payments.
export default function StripePage() {
  redirect("/dashboard/payments");
}
