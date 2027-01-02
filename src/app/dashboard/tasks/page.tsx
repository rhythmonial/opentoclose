import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPage, todayISO } from "@/lib/staff";
import { clientDirectory } from "@/lib/clientDirectory";
import { ClientPicker } from "@/components/ClientPicker";
import { SITE_PAGES, pageLabel } from "@/lib/sitePages";
import { addTask, deleteTask, setTaskDone, updateTask } from "./actions";
import {
  addTemplateItem,
  createTemplate,
  deleteTemplate,
  deleteTemplateItem,
  launchTemplate,
  renameTemplate,
  updateTemplateItem,
} from "./template-actions";

export const metadata: Metadata = { title: "My Tasks | OTC Setup with Josie" };

const VIEWS = [
  ["due", "Due"],
  ["completed", "Completed"],
  ["templates", "Templates"],
] as const;
type View = (typeof VIEWS)[number][0];
const RECUR_LABEL: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };
const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const BTN = "rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white";

function Pencil() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

// "Tu 01/05" (with the year when it isn't this year). Dates are Eastern.
const DOW = ["Su", "M", "Tu", "W", "Th", "F", "Sa"];
function taskDay(d: string, thisYear: string) {
  const ymd = d.length === 10 ? d : new Date(d).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const dow = DOW[new Date(`${ymd}T12:00:00Z`).getUTCDay()];
  return `${dow} ${ymd.slice(5, 7)}/${ymd.slice(8, 10)}${ymd.slice(0, 4) === thisYear ? "" : `/${ymd.slice(2, 4)}`}`;
}

function EditPopover({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="relative shrink-0">
      <summary
        aria-label={label}
        title={label}
        className="flex h-7 w-7 cursor-pointer list-none items-center justify-center rounded-md text-ink-soft hover:bg-bg hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <Pencil />
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-80 rounded-xl border border-border bg-surface p-3 shadow-lg">{children}</div>
    </details>
  );
}

// Tasks > My Tasks: Due (grouped Overdue, Today, Tomorrow, Later, repeating
// ones included), Completed, and Templates (sets of tasks due a number of days
// after you launch them). The tab is in the address (?view=).
export default async function MyTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; template?: string; launched?: string }>;
}) {
  const me = await requireStaffPage();
  const params = await searchParams;
  const view: View = params.view === "templates" ? "templates" : params.view === "completed" ? "completed" : "due";
  const supabase = await createClient();
  const [{ data: tasks }, directory, { data: templates }, { data: events }] = await Promise.all([
    supabase.from("staff_tasks").select("*").eq("owner_id", me.id).order("due_date", { ascending: true, nullsFirst: false }),
    clientDirectory(),
    supabase.from("task_templates").select("id, name, created_at").eq("owner_id", me.id).order("name"),
    supabase.from("events").select("id, slug, title").order("created_at", { ascending: false }),
  ]);
  // The pages a task can link to, with each event's page and registration form.
  const pages = [
    ...SITE_PAGES,
    {
      group: "Events",
      pages: (events ?? []).flatMap((e) => [
        { href: `/dashboard/socials?tab=events&event=${e.id}#event-${e.id}`, label: `${e.title} (Events tab)` },
        { href: `/events/${e.slug}`, label: `${e.title} (registration form)` },
      ]),
    },
  ].filter((g) => g.pages.length > 0);
  const labelOf = (href: string) =>
    pages.flatMap((g) => g.pages).find((p) => p.href === href)?.label ?? pageLabel(href);

  const today = todayISO();
  const thisYear = today.slice(0, 4);
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowISO = tomorrow.toISOString().slice(0, 10);
  const open = (tasks ?? []).filter((t) => !t.done_at);
  const completed = (tasks ?? []).filter((t) => t.done_at).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")).slice(0, 200);
  const groups = [
    { key: "overdue", label: "Overdue", items: open.filter((t) => t.due_date && t.due_date < today) },
    { key: "today", label: "Today", items: open.filter((t) => t.due_date === today) },
    { key: "tomorrow", label: "Tomorrow", items: open.filter((t) => t.due_date === tomorrowISO) },
    { key: "future", label: "Later", items: open.filter((t) => !t.due_date || t.due_date > tomorrowISO) },
  ];
  const overdueCount = groups[0].items.length;
  const accountName = new Map(directory.map((a) => [a.id, a.name]));
  const pickable = directory.filter((a) => a.status !== "churned");

  const pageSelect = (value: string | null) => (
    <select name="link" defaultValue={value ?? ""} className={INPUT} aria-label="Quick link">
      <option value="">No page link</option>
      {value && !pages.some((g) => g.pages.some((p) => p.href === value)) && <option value={value}>{value}</option>}
      {pages.map((g) => (
        <optgroup key={g.group} label={g.group}>
          {g.pages.map((p) => (
            <option key={p.href} value={p.href}>
              {p.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );

  const recurSelect = (value: string) => (
    <select name="recurrence" defaultValue={value} className={INPUT}>
      <option value="none">Doesn&rsquo;t repeat</option>
      <option value="daily">Daily</option>
      <option value="weekly">Weekly</option>
      <option value="monthly">Monthly</option>
      <option value="yearly">Yearly</option>
    </select>
  );

  const taskRow = (t: NonNullable<typeof tasks>[number]) => {
    const late = !t.done_at && t.due_date && t.due_date < today;
    return (
      <li key={t.id} className="flex items-start gap-3 px-3 py-2.5">
        <form action={setTaskDone}>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="done" value={t.done_at ? "0" : "1"} />
          <button
            type="submit"
            aria-label={t.done_at ? "Mark not done" : "Mark done"}
            title={t.done_at ? "Mark not done" : "Mark done"}
            className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-md border ${
              t.done_at ? "border-success bg-success text-white" : "border-border bg-bg hover:border-accent"
            }`}
          >
            {t.done_at && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m5 12 5 5 9-11" />
              </svg>
            )}
          </button>
        </form>
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-semibold ${t.done_at ? "text-ink-faint line-through" : "text-ink"}`}>{t.title}</div>
          {t.client_account_id && accountName.get(t.client_account_id) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {t.client_account_id && accountName.get(t.client_account_id) && (
                <Link href={`/dashboard/clients/${t.client_account_id}`} className="text-accent hover:underline">
                  {accountName.get(t.client_account_id)}
                </Link>
              )}
            </div>
          )}
          {t.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{t.notes}</p>}
        </div>
        <span className={`mt-0.5 flex shrink-0 items-center gap-1 text-xs tabular-nums ${late ? "font-semibold text-danger" : "text-ink-soft"}`}>
          {t.done_at ? (
            <>
              <span className="text-success" aria-label="Done" title="Done">
                &#10003;
              </span>
              {taskDay(t.done_at, thisYear)}
            </>
          ) : (
            <>
              {t.recurrence !== "none" && (
                <span className="text-accent" title={`Repeats ${RECUR_LABEL[t.recurrence].toLowerCase()}`} aria-label={`Repeats ${RECUR_LABEL[t.recurrence].toLowerCase()}`}>
                  <RepeatIcon />
                </span>
              )}
              {t.due_date ? taskDay(t.due_date, thisYear) : "No date"}
            </>
          )}
        </span>
        <EditPopover label="Edit task">
          <form action={updateTask} className="flex flex-col gap-2">
            <input type="hidden" name="id" value={t.id} />
            <input name="title" defaultValue={t.title} required className={INPUT} />
            <input type="date" name="due_date" defaultValue={t.due_date ?? ""} className={INPUT} aria-label="Due date" />
            {recurSelect(t.recurrence)}
            {pageSelect(t.link)}
            <ClientPicker accounts={pickable} people={false} defaultAccountId={t.client_account_id} placeholder="Client (optional)" />
            <textarea name="notes" defaultValue={t.notes} rows={3} placeholder="Notes" className={INPUT} />
            <button type="submit" className={BTN}>
              Save
            </button>
          </form>
          <form action={deleteTask} className="mt-2 text-right">
            <input type="hidden" name="id" value={t.id} />
            <button type="submit" className="text-xs font-semibold text-danger hover:underline">
              Delete task
            </button>
          </form>
        </EditPopover>
        {t.link ? (
          <Link
            href={t.link}
            title={`Open ${labelOf(t.link)}`}
            aria-label={`Open ${labelOf(t.link)}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-accent hover:bg-bg"
          >
            <LinkIcon />
          </Link>
        ) : (
          <span className="w-7 shrink-0" aria-hidden />
        )}
      </li>
    );
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 sm:py-9">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">My Tasks</h1>

      {view !== "templates" && (
        <form action={addTask} className="mt-5 flex flex-wrap items-start gap-2 rounded-xl border border-border bg-surface p-3">
          <input name="title" required placeholder="Add a task" className={`${INPUT} min-w-[220px] flex-1`} />
          <input type="date" name="due_date" defaultValue={today} className={INPUT} aria-label="Due date" />
          {recurSelect("none")}
          {pageSelect(null)}
          <div className="w-64">
            <ClientPicker accounts={pickable} people={false} placeholder="Client (optional)" />
          </div>
          <button type="submit" className={BTN}>
            Add
          </button>
        </form>
      )}

      {params.launched && view === "due" && (
        <div className="mt-4 rounded-lg border border-success/30 bg-success-soft px-4 py-2.5 text-sm font-semibold text-success">
          Template launched: {params.launched} task{params.launched === "1" ? "" : "s"} added.
        </div>
      )}

      <nav className="mt-6 flex gap-6 border-b border-border">
        {VIEWS.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/tasks?view=${key}`}
            className={`flex items-center gap-1.5 border-b-2 px-1 pb-2 text-sm font-semibold ${
              view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {label}
            {key === "due" && open.length > 0 && (
              <span
                className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-caption text-[10px] font-bold ${
                  overdueCount > 0 ? "bg-danger text-white" : "bg-bg text-ink-soft"
                }`}
                title={overdueCount > 0 ? `${overdueCount} overdue` : undefined}
              >
                {open.length}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {view === "due" &&
        (open.length === 0 ? (
          <p className="mt-6 text-sm text-ink-faint">Nothing due. Add a task above or launch a template.</p>
        ) : (
          groups
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <section key={g.key} className="mt-5">
                <h2 className={`text-sm font-bold ${g.key === "overdue" ? "text-danger" : "text-ink"}`}>
                  {g.label} <span className="font-normal text-ink-faint">({g.items.length})</span>
                </h2>
                <ul className="mt-2 divide-y divide-border-soft rounded-xl border border-border bg-surface">{g.items.map(taskRow)}</ul>
              </section>
            ))
        ))}

      {view === "completed" &&
        (completed.length === 0 ? (
          <p className="mt-6 text-sm text-ink-faint">Nothing completed yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">{completed.map(taskRow)}</ul>
        ))}

      {view === "templates" && <Templates templates={templates ?? []} openId={params.template} accounts={pickable} today={today} />}
    </main>
  );
}

async function Templates({
  templates,
  openId,
  accounts,
  today,
}: {
  templates: { id: string; name: string }[];
  openId?: string;
  accounts: Awaited<ReturnType<typeof clientDirectory>>;
  today: string;
}) {
  const current = templates.find((t) => t.id === openId);
  const supabase = await createClient();
  const { data: items } = current
    ? await supabase.from("task_template_items").select("*").eq("template_id", current.id).order("day_offset").order("sort_order")
    : { data: [] };
  const { data: counts } = await supabase.from("task_template_items").select("template_id");
  const countBy = new Map<string, number>();
  for (const c of counts ?? []) countBy.set(c.template_id, (countBy.get(c.template_id) ?? 0) + 1);

  return (
    <div className="mt-5 grid gap-5 md:grid-cols-[220px_1fr]">
      <div>
        <ul className="flex flex-col gap-1">
          {templates.map((t) => (
            <li key={t.id}>
              <Link
                href={`/dashboard/tasks?view=templates&template=${t.id}`}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
                  t.id === current?.id ? "bg-accent-soft font-semibold text-accent" : "text-ink hover:bg-bg"
                }`}
              >
                <span className="truncate">{t.name}</span>
                <span className="text-xs text-ink-faint">{countBy.get(t.id) ?? 0}</span>
              </Link>
            </li>
          ))}
        </ul>
        <form action={createTemplate} className="mt-3 flex gap-2">
          <input name="name" required placeholder="New template" className={`${INPUT} min-w-0 flex-1`} />
          <button type="submit" className="rounded-lg border border-border px-3 text-sm font-semibold text-ink">
            Add
          </button>
        </form>
      </div>

      {!current ? (
        <p className="text-sm text-ink-faint">
          {templates.length ? "Pick a template to edit or launch it." : "Make a template: a set of tasks, each due a number of days after you launch it."}
        </p>
      ) : (
        <div className="min-w-0">
          <form action={renameTemplate} className="flex items-center gap-2">
            <input type="hidden" name="id" value={current.id} />
            <input name="name" defaultValue={current.name} required className={`${INPUT} min-w-0 flex-1 font-semibold`} aria-label="Template name" />
            <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink">
              Rename
            </button>
          </form>

          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="bg-bg text-left text-xs text-ink-soft">
                <tr>
                  <th className="w-20 px-3 py-2 font-semibold">Day</th>
                  <th className="px-3 py-2 font-semibold">Task</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {(items ?? []).map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2 align-top text-ink-soft">Day {i.day_offset}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-ink">{i.title}</div>
                      {i.notes && <div className="whitespace-pre-wrap text-xs text-ink-soft">{i.notes}</div>}
                    </td>
                    <td className="px-1 py-1 align-top">
                      <EditPopover label="Edit task">
                        <form action={updateTemplateItem} className="flex flex-col gap-2">
                          <input type="hidden" name="id" value={i.id} />
                          <label className="flex items-center gap-2 text-sm text-ink-soft">
                            Day
                            <input type="number" name="day_offset" min={0} defaultValue={i.day_offset} className={`${INPUT} w-20`} />
                          </label>
                          <input name="title" defaultValue={i.title} required className={INPUT} />
                          <textarea name="notes" defaultValue={i.notes} rows={3} placeholder="Notes" className={INPUT} />
                          <button type="submit" className={BTN}>
                            Save
                          </button>
                        </form>
                        <form action={deleteTemplateItem} className="mt-2 text-right">
                          <input type="hidden" name="id" value={i.id} />
                          <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                            Remove from template
                          </button>
                        </form>
                      </EditPopover>
                    </td>
                  </tr>
                ))}
                {(items ?? []).length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-3 py-3 text-ink-faint">
                      No tasks yet. Add the first one below (day 0 is the launch day).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <form action={addTemplateItem} className="flex flex-wrap items-start gap-2 border-t border-border bg-bg/50 p-3">
              <input type="hidden" name="template_id" value={current.id} />
              <label className="flex items-center gap-1.5 text-sm text-ink-soft">
                Day
                <input type="number" name="day_offset" min={0} defaultValue={0} className={`${INPUT} w-20`} />
              </label>
              <input name="title" required placeholder="Task" className={`${INPUT} min-w-[180px] flex-1`} />
              <input name="notes" placeholder="Notes (optional)" className={`${INPUT} min-w-[160px] flex-1`} />
              <button type="submit" className={BTN}>
                Add
              </button>
            </form>
          </div>

          <form action={launchTemplate} className="mt-5 rounded-xl border border-border bg-surface p-4">
            <input type="hidden" name="template_id" value={current.id} />
            <h3 className="text-[15px] font-bold text-ink">Launch</h3>
            <p className="mt-0.5 text-xs text-ink-soft">Adds these tasks to Due, each that many days after the start date.</p>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <input type="date" name="start_date" required defaultValue={today} className={INPUT} aria-label="Start date" />
              <div className="w-72">
                <ClientPicker accounts={accounts} people={false} placeholder="Client (optional)" />
              </div>
              <button type="submit" disabled={(items ?? []).length === 0} className={`${BTN} disabled:opacity-50`}>
                Launch
              </button>
            </div>
          </form>

          <form action={deleteTemplate} className="mt-3 text-right">
            <input type="hidden" name="id" value={current.id} />
            <button type="submit" className="text-xs font-semibold text-danger hover:underline">
              Delete template
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
