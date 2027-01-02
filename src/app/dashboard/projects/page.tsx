import { redirect } from "next/navigation";

// The old Setups list is part of Setups now.
export default function ProjectsPage() {
  redirect("/dashboard/setups");
}
