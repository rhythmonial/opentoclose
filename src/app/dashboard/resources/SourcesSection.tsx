import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { UrlDetails } from "@/components/UrlDetails";
import {
  addEntryIdea,
  addSource,
  checkSourceNow,
  deleteSource,
  dismissEntry,
  quickAddPost,
  restoreEntry,
  saveSource,
} from "./source-actions";
import { MarkSourcesSeen } from "./MarkSourcesSeen";
import { isFacebook } from "@/lib/ideaSources";

type Source = Tables<"idea_sources">;
type Entry = Tables<"idea_source_entries">;

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const labelClass = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const buttonClass = "rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90";
const smallButton =
  "rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-ink-soft hover:border-accent hover:text-accent";
const iconButton =
  "flex h-[28px] w-[28px] items-center justify-center rounded-lg border border-border text-ink-faint";

const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

const entryKeys = (e: Entry) => (
  <>
    <input type="hidden" name="source_id" value={e.source_id} />
    <input type="hidden" name="entry_key" value={e.entry_key} />
  </>
);

const shortDate = (ymd: string | null) =>
  ymd
    ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : "";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });

// How many of a source's entries show before the rest fold away.
const SHOWN = 8;

function sourceFields(s?: Source) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Name
          <input name="name" defaultValue={s?.name} placeholder="OpenToClose bug fixes" className={inputClass} />
        </label>
        <label className={labelClass}>
          Link
          <input name="url" type="url" required defaultValue={s?.url} placeholder="https://" className={inputClass} />
        </label>
      </div>
      <label className={labelClass}>
        Notes
        <input name="notes" defaultValue={s?.notes ?? ""} placeholder="What to look for here" className={inputClass} />
      </label>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" name="watch" defaultChecked={s ? s.watch : true} />
        Watch it: check daily and add new entries to Production as ideas (not for Facebook; use Quick add)
      </label>
    </>
  );
}

function EntryRow({ e }: { e: Entry }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft px-4 py-2.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        {e.link ? (
          <a
            href={e.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-ink hover:text-accent"
          >
            {e.title}
          </a>
        ) : (
          <span className="text-sm font-semibold text-ink">{e.title}</span>
        )}
        {e.is_new && (
          <span className="ml-2 rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">New</span>
        )}
        {e.entry_date && <span className="ml-2 text-xs text-ink-faint">{shortDate(e.entry_date)}</span>}
        {e.summary && <p className="mt-0.5 line-clamp-2 text-xs text-ink-soft">{e.summary}</p>}
      </div>
      {e.video_id ? (
        <Link
          href={`/dashboard/resources?view=production&video=${e.video_id}#v-${e.video_id}`}
          className="shrink-0 text-xs font-semibold text-accent"
        >
          In Production &rarr;
        </Link>
      ) : (
        <div className="flex shrink-0 items-center gap-1.5">
          <form action={addEntryIdea}>
            {entryKeys(e)}
            <button
              type="submit"
              title="Add to Production as an idea"
              className={`${iconButton} text-base font-semibold hover:border-accent hover:text-accent`}
            >
              +<span className="sr-only">Add to Production as an idea</span>
            </button>
          </form>
          <form action={dismissEntry}>
            {entryKeys(e)}
            <button type="submit" title="Delete" className={`${iconButton} hover:border-danger hover:text-danger`}>
              <TrashIcon />
              <span className="sr-only">Delete</span>
            </button>
          </form>
        </div>
      )}
    </li>
  );
}

// Resources > Sources: places to get content ideas from. Watched ones are
// checked daily and their new entries land in Production as ideas.
// A source opens and closes by clicking its name; which ones are open is
// kept in the address (?source-<id>=open).
export const sourceParam = (id: string) => `source-${id.slice(0, 8)}`;

export async function SourcesSection({ openSources }: { openSources: string[] }) {
  const supabase = await createClient();
  const [{ data: sources }, { data: entries }] = await Promise.all([
    supabase.from("idea_sources").select("*").order("created_at"),
    supabase
      .from("idea_source_entries")
      .select("*")
      .order("entry_date", { ascending: false, nullsFirst: false })
      .order("seen_at", { ascending: false }),
  ]);

  const live = (entries ?? []).filter((e) => !e.dismissed_at);
  const deleted = (entries ?? [])
    .filter((e) => e.dismissed_at)
    .sort((a, b) => b.dismissed_at!.localeCompare(a.dismissed_at!));
  const sourceName = new Map((sources ?? []).map((s) => [s.id, s.name]));
  // Quick add starts on the first Facebook source.
  const quickSource = (sources ?? []).find((s) => isFacebook(s.url));

  return (
    <div className="mt-6 max-w-4xl">
      <MarkSourcesSeen />
      <p className="text-sm text-ink-soft">
        Places to get content ideas from. A watched source is checked every morning, and anything new on it is added
        to Production as an idea. When you add a source, what&rsquo;s already there is listed below it; click + on any
        you want, or the trash to move it to Deleted (it won&rsquo;t be added again).
      </p>

      <details className="mt-4 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-accent">Quick add a post</summary>
        <form action={quickAddPost} className="flex flex-col gap-3 border-t border-border px-4 py-4">
          <p className="text-xs text-ink-soft">
            For a post the site can&rsquo;t read itself, like one in a private Facebook group: paste it here and it
            becomes an idea in Production.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              From
              <select name="source_id" defaultValue={quickSource?.id ?? ""} className={inputClass}>
                <option value="">Not from a source</option>
                {(sources ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Link to the post
              <input name="link" type="url" placeholder="https://www.facebook.com/groups/..." className={inputClass} />
            </label>
          </div>
          <label className={labelClass}>
            The post
            <textarea name="post" required rows={5} placeholder="Paste the post (or the question) here" className={inputClass} />
          </label>
          <label className={labelClass}>
            Idea title (optional)
            <input name="title" placeholder="Uses the post's first line if empty" className={inputClass} />
          </label>
          <div>
            <button type="submit" className={buttonClass}>
              Add idea
            </button>
          </div>
        </form>
      </details>

      <details className="mt-3 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-accent">+ Add a source</summary>
        <form action={addSource} className="flex flex-col gap-3 border-t border-border px-4 py-4">
          {sourceFields()}
          <div>
            <button type="submit" className={buttonClass}>
              Add source
            </button>
          </div>
        </form>
      </details>

      <div className="mt-6 flex flex-col gap-5">
        {(sources ?? []).length === 0 && <p className="text-sm text-ink-faint">No sources yet.</p>}
        {(sources ?? []).map((s) => {
          const list = live.filter((e) => e.source_id === s.id);
          const added = list.filter((e) => e.video_id).length;
          // Entries not yet in Production (deleted ones are already left out).
          const potential = list.length - added;
          return (
            <UrlDetails
              key={s.id}
              param={sourceParam(s.id)}
              // Opens by itself when it has new entries.
              open={openSources.includes(sourceParam(s.id)) || list.some((e) => e.is_new)}
              className="overflow-hidden rounded-xl border border-border bg-surface"
            >
              <summary className="cursor-pointer px-4 py-3">
                <span className="font-display text-base font-bold text-ink">{s.name}</span>
                <span
                  className="ml-1.5 text-sm text-ink-faint"
                  title={`${potential} potential idea${potential === 1 ? "" : "s"}`}
                >
                  ({potential})
                </span>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${s.name}`}
                  className="ml-2 inline-flex align-[-2px] text-ink-faint hover:text-accent"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <path d="M15 3h6v6" />
                    <path d="M10 14 21 3" />
                  </svg>
                  <span className="sr-only">Open {s.name}</span>
                </a>
              </summary>
              <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border px-4 py-3">
                <div className="min-w-0">
                  {s.notes && <p className="text-xs text-ink-soft">{s.notes}</p>}
                  <p className="mt-0.5 text-xs text-ink-faint">
                    {isFacebook(s.url) ? "Quick add only" : s.watch ? "Watching" : "Not watching"}
                    {s.last_checked_at && ` \u00b7 checked ${when(s.last_checked_at)}`}
                    {` \u00b7 ${list.length} entries, ${added} in Production`}
                  </p>
                  {s.last_error && <p className="mt-0.5 text-xs font-semibold text-red-600">{s.last_error}</p>}
                </div>
                {!isFacebook(s.url) && (
                  <form action={checkSourceNow}>
                    <input type="hidden" name="id" value={s.id} />
                    <button type="submit" className={smallButton}>
                      Check now
                    </button>
                  </form>
                )}
              </div>

              {list.length > 0 && (
                <ul className="border-t border-border">
                  {list.slice(0, SHOWN).map((e) => (
                    <EntryRow key={e.entry_key} e={e} />
                  ))}
                </ul>
              )}
              {list.length > SHOWN && (
                <details className="border-t border-border">
                  <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-ink-soft">
                    Older ({list.length - SHOWN})
                  </summary>
                  <ul className="border-t border-border-soft">
                    {list.slice(SHOWN).map((e) => (
                      <EntryRow key={e.entry_key} e={e} />
                    ))}
                  </ul>
                </details>
              )}

              <details className="border-t border-border">
                <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-ink-soft">Edit</summary>
                <div className="flex flex-col gap-3 border-t border-border-soft px-4 py-4">
                  <form action={saveSource} className="flex flex-col gap-3">
                    <input type="hidden" name="id" value={s.id} />
                    {sourceFields(s)}
                    <div>
                      <button type="submit" className={buttonClass}>
                        Save
                      </button>
                    </div>
                  </form>
                  <form action={deleteSource}>
                    <input type="hidden" name="id" value={s.id} />
                    <ConfirmSubmitButton
                      confirmMessage={`Remove ${s.name}? Ideas already added stay in Production.`}
                      className="text-xs font-semibold text-red-600"
                    >
                      Remove source
                    </ConfirmSubmitButton>
                  </form>
                </div>
              </details>
            </UrlDetails>
          );
        })}
      </div>

      {deleted.length > 0 && (
        <details className="mt-8 rounded-xl border border-border bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink-soft">
            Deleted ({deleted.length})
          </summary>
          <ul className="border-t border-border">
            {deleted.map((e) => (
              <li
                key={`${e.source_id}:${e.entry_key}`}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft px-4 py-2.5 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-sm text-ink-soft">{e.title}</span>
                  <span className="ml-2 text-xs text-ink-faint">{sourceName.get(e.source_id)}</span>
                </div>
                <form action={restoreEntry}>
                  {entryKeys(e)}
                  <button type="submit" className={smallButton}>
                    Restore
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
