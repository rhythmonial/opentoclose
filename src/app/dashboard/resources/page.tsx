import { redirect } from "next/navigation";

// Resources moved: Production is Content > Production (its tracker tab), and
// Published and Sources are Content > Library. Old links land in the right
// place.
export default async function ResourcesRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { view, ...rest } = params;
  const keep = Object.entries(rest).filter((e): e is [string, string] => typeof e[1] === "string");
  const qs = (extra: Record<string, string>) => new URLSearchParams({ ...extra, ...Object.fromEntries(keep) }).toString();
  if (view === "sources" || view === "published" || (!view && rest.tab)) {
    redirect(`/dashboard/library?${qs({ view: view === "sources" ? "sources" : "published" })}`);
  }
  redirect(`/dashboard/production?${qs({ view: "tracker" })}`);
}
