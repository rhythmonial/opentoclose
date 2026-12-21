import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { MarkdownTextarea } from "@/components/MarkdownTextarea";
import {
  RESOURCE_CATEGORIES,
  type ResourceCategory,
} from "@/lib/resourceCategories";
import {
  addResourceItem,
  updateResourceItem,
  deleteResourceItem,
} from "@/app/dashboard/resources/actions";

const FIELD_HINTS: Record<
  ResourceCategory,
  { title: string; url: string; body: string }
> = {
  training: {
    title: "Video title",
    url: "Video link (YouTube, Vimeo or Loom embed automatically)",
    body: "Description (optional)",
  },
  replay: {
    title: "Replay title",
    url: "Recording link",
    body: "Notes (optional)",
  },
  faq: {
    title: "Question",
    url: "Related link (optional)",
    body: "Answer",
  },
  custom: {
    title: "Video title",
    url: "Video link",
    body: "Message for them (optional)",
  },
};

const inputClass =
  "rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";

// The Resource Center editor (training videos, replays, FAQs), shown on the
// Resources page. The category is in the address (?tab=).
export async function ResourcesSection({ tab }: { tab?: string }) {
  const category: ResourceCategory =
    RESOURCE_CATEGORIES.find((c) => c.value === tab)?.value ?? "training";
  const hints = FIELD_HINTS[category];
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("resource_items")
    .select("*")
    .eq("category", category)
    .order("sort_order");
  // Custom videos are for one client each: pick whose.
  const { data: accounts } =
    category === "custom"
      ? await supabase.from("client_accounts").select("id, name").order("name")
      : { data: [] };
  const clientSelect = (value?: string | null, form?: string) => (
    <label className="flex flex-col gap-1.5 sm:col-span-2">
      <span className="text-xs font-medium text-ink-soft">Client (only they see it)</span>
      <select name="client_account_id" form={form} required defaultValue={value ?? ""} className={inputClass}>
        <option value="" disabled>
          Pick a client
        </option>
        {(accounts ?? []).map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section id="resources" className="scroll-mt-4">
      <p className="mt-1 text-sm text-ink-soft">
        What clients see in their Resource Center. Changes show up right away.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {RESOURCE_CATEGORIES.map((c) => (
          <Link
            key={c.value}
            href={`/dashboard/resources?view=published&tab=${c.value}`}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${
              category === c.value
                ? "bg-accent text-white"
                : "border border-border text-ink-soft"
            }`}
          >
            {c.label}
          </Link>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3">
        {(items ?? []).map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-border bg-surface p-5"
          >
            <form
              id={`resource-${item.id}`}
              action={updateResourceItem}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <input type="hidden" name="id" value={item.id} />
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-soft">
                  {hints.title}
                </span>
                <input
                  name="title"
                  required
                  defaultValue={item.title}
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-soft">
                  {hints.url}
                </span>
                <input
                  name="url"
                  type="url"
                  defaultValue={item.url ?? ""}
                  className={inputClass}
                />
              </label>
              {category === "custom" && clientSelect(item.client_account_id)}
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-ink-soft">
                  {hints.body}
                </span>
                <MarkdownTextarea
                  name="body"
                  rows={3}
                  defaultValue={item.body ?? ""}
                />
              </label>
            </form>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="submit"
                form={`resource-${item.id}`}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
              >
                Save
              </button>
              <form action={deleteResourceItem}>
                <input type="hidden" name="id" value={item.id} />
                <ConfirmSubmitButton
                  confirmMessage={`Delete "${item.title}"? This cannot be undone.`}
                  title="Delete"
                  className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-danger"
                >
                  Delete
                </ConfirmSubmitButton>
              </form>
            </div>
          </div>
        ))}

        {(items ?? []).length === 0 && (
          <p className="rounded-xl border border-border bg-surface p-5 text-sm text-ink-soft">
            Nothing here yet.
          </p>
        )}

        <details className="rounded-xl border border-dashed border-border bg-bg p-5">
          <summary className="cursor-pointer text-sm font-semibold text-accent">
            + Add to{" "}
            {RESOURCE_CATEGORIES.find((c) => c.value === category)?.label}
          </summary>
          <form
            action={addResourceItem}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <input type="hidden" name="category" value={category} />
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-soft">
                {hints.title}
              </span>
              <input name="title" required className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-soft">
                {hints.url}
              </span>
              <input name="url" type="url" className={inputClass} />
            </label>
            {category === "custom" && clientSelect()}
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-ink-soft">
                {hints.body}
              </span>
              <MarkdownTextarea name="body" rows={3} />
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
              >
                Add
              </button>
            </div>
          </form>
        </details>
      </div>
    </section>
  );
}
