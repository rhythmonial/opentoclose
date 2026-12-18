import { redirect } from "next/navigation";

// The earlier homepage (with the public plans and pricing) is retired: the
// founding members page is the homepage.
export default function ClassicHomePage() {
  redirect("/");
}
