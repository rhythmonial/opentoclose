import { redirect } from "next/navigation";

// Deliverables now live in Clients > Offboarding.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const p = new URLSearchParams({ view: "deliverables" });
  for (const k of ["client", "status"]) if (sp[k]) p.set(k, sp[k]!);
  redirect(`/dashboard/offboarding?${p}`);
}
