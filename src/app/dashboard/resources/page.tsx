import { redirect } from "next/navigation";

// Resources now live on the Content page.
export default async function ResourcesEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  redirect(`/dashboard/tasks${tab ? `?tab=${encodeURIComponent(tab)}` : ""}#resources`);
}
