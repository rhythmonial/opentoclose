import { redirect } from "next/navigation";

// Resources moved to Content > Library (Published, Production Tracker and
// Sources). Old links land in the right
// tab.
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
    redirect(`/dashboard/content?${qs({ view: view === "sources" ? "sources" : "published" })}`);
  }
  redirect(`/dashboard/content?${qs({ view: "tracker" })}`);
}
