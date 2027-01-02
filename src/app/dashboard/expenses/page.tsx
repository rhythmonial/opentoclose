import { redirect } from "next/navigation";

// Expenses is a tab of Finance > Tracking now (the month and an open
// expense carry over).
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; expense?: string }> }) {
  const { month, expense } = await searchParams;
  const q = new URLSearchParams({ view: "expenses" });
  if (month) q.set("month", month);
  if (expense) q.set("expense", expense);
  redirect(`/dashboard/tracking?${q}`);
}
