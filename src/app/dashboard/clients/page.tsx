import { redirect } from "next/navigation";

// Clients is now Setups; old links (and their open sections) still work.
export default async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { audits, clients, setups } = await searchParams;
  const q = new URLSearchParams();
  if (audits) q.set("audits", audits);
  if (clients) q.set("existing", clients);
  if (setups) q.set("new", setups);
  const qs = q.toString();
  redirect(`/dashboard/setups${qs ? `?${qs}` : ""}`);
}
