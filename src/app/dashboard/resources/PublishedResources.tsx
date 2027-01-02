import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { RESOURCE_CATEGORIES } from "@/lib/resourceCategories";
import { UrlDetails } from "@/components/UrlDetails";

// Production > Published, at the top: what's in the Resource Center, by
// tab, each linked to its Creation item (where it's edited).
export async function PublishedResources({ open }: { open?: boolean }) {
  const supabase = await createClient();
  const [{ data: items }, { data: videos }] = await Promise.all([
    supabase.from("resource_items").select("id, category, title, viewer_emails, thumbnail_url").order("sort_order"),
    supabase.from("social_videos").select("id, resource_item_id").not("resource_item_id", "is", null),
  ]);
  const videoOf = new Map((videos ?? []).map((v) => [v.resource_item_id!, v.id]));
  return (
    <UrlDetails param="rc" defaultOpen open={Boolean(open)} className="rounded-xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-display text-lg font-bold text-ink">Resource Center</summary>
      <p className="mt-1 text-sm text-ink-soft">
        What clients see in their Resource Center. Add or change these from Creation (Finalizing); Library shows them the way
        clients do.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {RESOURCE_CATEGORIES.map((c) => {
          const list = (items ?? []).filter((i) => i.category === c.value);
          return (
            <div key={c.value} className="rounded-xl border border-border bg-surface">
              <div className="flex items-baseline justify-between border-b border-border-soft px-4 py-2.5">
                <Link href={`/dashboard/library?tab=${c.value}`} className="text-sm font-bold text-ink hover:text-accent">
                  {c.label}
                </Link>
                <span className="text-xs text-ink-faint">{list.length}</span>
              </div>
              <ul className="divide-y divide-border-soft">
                {list.map((i) => {
                  const vid = videoOf.get(i.id);
                  return (
                    <li key={i.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                      {vid ? (
                        <Link href={`/dashboard/content?view=tracker&video=${vid}#v-${vid}`} className="min-w-0 flex-1 truncate text-ink hover:text-accent">
                          {i.title}
                        </Link>
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-ink">{i.title}</span>
                      )}
                      {c.value === "custom" && (
                        <span className="shrink-0 text-xs text-ink-faint">
                          {i.viewer_emails.length} viewer{i.viewer_emails.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </li>
                  );
                })}
                {list.length === 0 && <li className="px-4 py-2.5 text-xs text-ink-faint">Nothing yet.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </UrlDetails>
  );
}
