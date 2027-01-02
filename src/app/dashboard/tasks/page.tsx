import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPage, todayISO } from "@/lib/staff";
import { clientDirectory } from "@/lib/clientDirectory";
import { ClientPicker } from "@/components/ClientPicker";
import { sitePages } from "@/lib/sitePages";
import { easternYmd } from "@/lib/audits";
import { REPEATS, whenLabel, whenValue } from "@/lib/taskTemplates";
import { AddMenu } from "./AddMenu";
import { ensureExpenseTasks } from "@/lib/expenses";
import { ensureSupportTasks } from "@/lib/supportTasks";
import { UrlDetails } from "@/components/UrlDetails";
import { runRepeatingLaunches } from "@/lib/templateLaunch";
import { PagePicker } from "./PagePicker";
import { WhenFields } from "./WhenFields";
import { addTask, deleteTask, setTaskDone, updateTask } from "./actions";
import {
  addTemplateItem,
  createTemplate,
  deleteTemplate,
  deleteTemplateItem,
  launchTemplate,
  archiveLaunch,
  refreshLaunch,
  stopTemplateRepeat,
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

function LinkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

// A task's date: "01/05" (with the year when it isn't this year) and its
// day of the week ("Tu"). Dates are Eastern.
const DOW = ["Su", "M", "Tu", "W", "Th", "F", "Sa"];
function taskDate(d: string, thisYear: string) {
  const ymd = d.length === 10 ? d : new Date(d).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return {
    dow: DOW[new Date(`${ymd}T12:00:00Z`).getUTCDay()],
    md: `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}${ymd.slice(0, 4) === thisYear ? "" : `/${ymd.slice(2, 4)}`}`,
  };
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
  searchParams: Promise<{ view?: string; template?: string; launched?: string; add?: string; support?: string }>;
}) {
  const me = await requireStaffPage();
  const params = await searchParams;
  const view: View = params.view === "templates" ? "templates" : params.view === "completed" ? "completed" : "due";
  const supabase = await createClient();
  // Repeating template launches due today go in first.
  await runRepeatingLaunches(supabase, me.id);
  if (me.isDev) await Promise.all([ensureExpenseTasks(supabase), ensureSupportTasks()]);
  const [{ data: tasks }, directory, { data: templates }, { data: eventRows }, { data: eventDates }] = await Promise.all([
    supabase.from("staff_tasks").select("*").eq("owner_id", me.id).is("archived_at", null).order("due_date", { ascending: true, nullsFirst: false }),
    clientDirectory(),
    supabase.from("task_templates").select("id, name, created_at").eq("owner_id", me.id).order("name"),
    supabase.from("events").select("id, slug, title, poll_closes_at, chosen_date_id, duration_minutes").order("created_at", { ascending: false }),
    supabase.from("event_dates").select("id, starts_at"),
  ]);
  // Planned (no date chosen yet) and upcoming events: their pages go under
  // Social Media > Events in the page dropdown, and templates can launch
  // against them.
  const nowMs = Date.parse(new Date().toISOString());
  const events = (eventRows ?? [])
    .map((e) => {
      const chosen = (eventDates ?? []).find((d) => d.id === e.chosen_date_id);
      return { ...e, startsAt: chosen?.starts_at ?? null };
    })
    .filter((e) => !e.startsAt || Date.parse(e.startsAt) + e.duration_minutes * 60_000 > nowMs);
  const pages = sitePages({
    "/dashboard/socials?tab=events": events.flatMap((e) => [
      { href: `/dashboard/socials?tab=events&event=${e.id}#event-${e.id}`, label: e.title },
      { href: `/events/${e.slug}`, label: `${e.title} (registration form)` },
    ]),
  });
  const labelOf = (href: string) => pages.flatMap((g) => g.pages).find((p) => p.href === href)?.path ?? href;

  const today = todayISO();
  const thisYear = today.slice(0, 4);
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowISO = tomorrow.toISOString().slice(0, 10);
  const open = (tasks ?? []).filter((t) => !t.done_at);
  const allDone = (tasks ?? []).filter((t) => t.done_at).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  // Finished support questions are their own group, above the rest.
  const supportDone = allDone.filter((t) => t.support_ticket_id).slice(0, 200);
  const completed = allDone.filter((t) => !t.support_ticket_id).slice(0, 200);
  const groups = [
    { key: "overdue", label: "Overdue", items: open.filter((t) => t.due_date && t.due_date < today) },
    { key: "today", label: "Today", items: open.filter((t) => t.due_date === today) },
    { key: "tomorrow", label: "Tomorrow", items: open.filter((t) => t.due_date === tomorrowISO) },
    { key: "future", label: "Later", items: open.filter((t) => !t.due_date || t.due_date > tomorrowISO) },
  ];
  const dueToday = groups[1].items.length;
  const accountName = new Map(directory.map((a) => [a.id, a.name]));
  const pickable = directory.filter((a) => a.status !== "churned");

  const pageSelect = (value: string | null, full = false) => <PagePicker groups={pages} defaultValue={value} full={full} />;
  const titleOf = new Map((tasks ?? []).map((t) => [t.id, t.title]));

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
        <form action={setTaskDone} id={`done-${t.id}`}>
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
          <div className={`text-sm font-semibold ${t.done_at ? "text-ink-faint line-through" : t.expense_id ? "text-danger" : "text-ink"}`}>
            {t.expense_id && (
              <span className="mr-1.5 rounded bg-danger/10 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wide text-danger">Expense</span>
            )}
            {t.title}
          </div>
          {t.support_ticket_id && !t.done_at && (
            <label className="mt-1 flex items-center gap-1.5 text-xs text-ink-soft">
              Time spent
              <input
                form={`done-${t.id}`}
                name="hours"
                type="number"
                min="0"
                max="24"
                step="0.25"
                placeholder="0"
                className="w-16 rounded-md border border-border bg-bg px-1.5 py-0.5 text-xs text-ink"
              />
              hrs <span className="text-ink-faint">(goes in their work log when you check it off)</span>
            </label>
          )}
          {t.client_account_id && accountName.get(t.client_account_id) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {t.client_account_id && accountName.get(t.client_account_id) && (
                <Link href={`/dashboard/clients/${t.client_account_id}`} className="text-accent hover:underline">
                  {accountName.get(t.client_account_id)}
                </Link>
              )}
            </div>
          )}
          {!t.done_at && !t.due_date && t.after_task_id && (
            <p className="mt-0.5 text-xs text-ink-faint">
              Due {t.after_days ?? 0} day{t.after_days === 1 ? "" : "s"} after &ldquo;{titleOf.get(t.after_task_id) ?? "another task"}&rdquo; is done
            </p>
          )}
          {t.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{t.notes}</p>}
        </div>
        <div className={`w-14 shrink-0 text-center text-xs leading-tight tabular-nums ${late ? "font-semibold text-danger" : "text-ink-soft"}`}>
          {t.done_at ? (
            <div className="pt-1.5">{taskDate(t.done_at, thisYear).md}</div>
          ) : t.due_date ? (
            <>
              <div className="font-semibold">{taskDate(t.due_date, thisYear).dow}</div>
              <div>{taskDate(t.due_date, thisYear).md}</div>
            </>
          ) : t.after_task_id ? (
            <div className="pt-1.5" title={`Due ${t.after_days ?? 0} days after "${titleOf.get(t.after_task_id) ?? "another task"}" is done`}>
              Waiting
            </div>
          ) : (
            <div className="pt-1.5">No date</div>
          )}
        </div>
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
          <span className="flex h-7 w-7 shrink-0 items-center justify-center text-ink-faint opacity-40" title="No page link (add one with the pencil)">
            <LinkIcon />
          </span>
        )}
        <EditPopover label="Edit task">
          <form action={updateTask} className="flex flex-col gap-2">
            <input type="hidden" name="id" value={t.id} />
            <input name="title" defaultValue={t.title} required className={INPUT} />
            <input type="date" name="due_date" defaultValue={t.due_date ?? ""} className={INPUT} aria-label="Due date" />
            {recurSelect(t.recurrence)}
            {pageSelect(t.link, true)}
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
      </li>
    );
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 sm:py-9">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">My Tasks</h1>
        <AddMenu
          initial={params.add === "task" || params.add === "template" ? params.add : null}
          templates={templates ?? []}
          taskForm={
        <form action={addTask} className="mt-3 flex flex-wrap items-start gap-2 rounded-xl border border-border bg-surface p-3">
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
          }
        />
      </div>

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
            {key === "due" && dueToday > 0 && (
              <span
                className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 font-caption text-[10px] font-bold text-white"
                title={`${dueToday} due today`}
              >
                {dueToday}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {view === "due" &&
        (open.length === 0 ? (
          <p className="mt-6 text-sm text-ink-faint">Nothing due. Use the + to add a task or launch a template.</p>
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

      {view === "completed" && supportDone.length > 0 && (
        <UrlDetails param="support" open={params.support === "open"} className="mt-4 rounded-xl border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold text-ink">
            Support tickets <span className="font-normal text-ink-faint">({supportDone.length})</span>
          </summary>
          <ul className="divide-y divide-border-soft border-t border-border-soft">{supportDone.map(taskRow)}</ul>
        </UrlDetails>
      )}
      {view === "completed" &&
        (completed.length === 0 ? (
          <p className="mt-6 text-sm text-ink-faint">Nothing completed yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">{completed.map(taskRow)}</ul>
        ))}

      {view === "templates" && <Templates templates={templates ?? []} openId={params.template} accounts={pickable} today={today} events={events} />}
    </main>
  );
}

async function Templates({
  templates,
  openId,
  accounts,
  today,
  events,
}: {
  templates: { id: string; name: string }[];
  openId?: string;
  accounts: Awaited<ReturnType<typeof clientDirectory>>;
  today: string;
  events: { id: string; title: string; poll_closes_at: string | null; startsAt: string | null }[];
}) {
  const current = templates.find((t) => t.id === openId);
  const supabase = await createClient();
  const { data: items } = current
    ? await supabase.from("task_template_items").select("*").eq("template_id", current.id).order("sort_order")
    : { data: [] };
  const { data: counts } = await supabase.from("task_template_items").select("template_id");
  const countBy = new Map<string, number>();
  for (const c of counts ?? []) countBy.set(c.template_id, (countBy.get(c.template_id) ?? 0) + 1);
  const usesEvent = (items ?? []).some((i) => i.anchor === "poll_close" || i.anchor === "event_date");
  const itemTitle = new Map((items ?? []).map((i) => [i.id, i.title]));
  const { data: repeats } = current
    ? await supabase.from("task_template_repeats").select("*").eq("template_id", current.id).order("created_at")
    : { data: [] };
  // Recent launches of this template, with how many of their tasks are open.
  const { data: launches } = current
    ? await supabase.from("task_template_launches").select("*").eq("template_id", current.id).order("start_date", { ascending: false }).limit(20)
    : { data: [] };
  const { data: launchTasks } = (launches ?? []).length
    ? await supabase
        .from("staff_tasks")
        .select("launch_id, done_at")
        .in("launch_id", (launches ?? []).map((l) => l.id))
        .is("archived_at", null)
    : { data: [] };
  const openIn = (id: string) => (launchTasks ?? []).filter((t) => t.launch_id === id && !t.done_at).length;
  const doneIn = (id: string) => (launchTasks ?? []).filter((t) => t.launch_id === id && t.done_at).length;
  const shortYmd = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const whenFields = (self?: { id: string; anchor: string; day_offset: number; after_item_id: string | null }) => (
    <WhenFields
      {...(self ? whenValue(self.anchor, self.day_offset, self.after_item_id) : {})}
      tasks={(items ?? []).filter((i) => i.id !== self?.id).map((i) => ({ id: i.id, title: i.title }))}
    />
  );
  const eventOn = (e: (typeof events)[number]) =>
    [e.poll_closes_at && `voting closes ${easternYmd(e.poll_closes_at).slice(5).replace("-", "/")}`, e.startsAt && `event ${easternYmd(e.startsAt).slice(5).replace("-", "/")}`]
      .filter(Boolean)
      .join(", ");

  return (
    <>
    <form action={createTemplate} className="mt-5 flex gap-2 rounded-xl border border-border bg-surface p-3">
      <input name="name" required placeholder="New template name" className={`${INPUT} min-w-0 flex-1`} />
      <button type="submit" className={BTN}>
        Add template
      </button>
    </form>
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
      </div>

      {!current ? (
        <p className="text-sm text-ink-faint">
          {templates.length
            ? "Pick a template to edit or launch it."
            : "Make a template: a set of tasks, each due a number of days after you launch it, or before or after an event's voting close or event date."}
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
                  <th className="w-44 px-3 py-2 font-semibold">When</th>
                  <th className="px-3 py-2 font-semibold">Task</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {(items ?? []).map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2 align-top text-ink-soft">{whenLabel(i.anchor, i.day_offset, i.after_item_id ? itemTitle.get(i.after_item_id) : undefined)}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-ink">{i.title}</div>
                      {i.notes && <div className="whitespace-pre-wrap text-xs text-ink-soft">{i.notes}</div>}
                    </td>
                    <td className="px-1 py-1 align-top">
                      <EditPopover label="Edit task">
                        <form action={updateTemplateItem} className="flex flex-col gap-2">
                          <input type="hidden" name="id" value={i.id} />
                          <input name="title" defaultValue={i.title} required className={INPUT} aria-label="Task" />
                          {whenFields(i)}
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
                      No tasks yet. Add the first one below. 0 days after the launch date is the launch day.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <form action={addTemplateItem} className="flex flex-col gap-2 border-t border-border bg-bg/50 p-3">
              <input type="hidden" name="template_id" value={current.id} />
              <div className="flex flex-wrap gap-2">
                <input name="title" required placeholder="Task" className={`${INPUT} min-w-[180px] flex-1`} />
                <input name="notes" placeholder="Notes (optional)" className={`${INPUT} min-w-[160px] flex-1`} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {whenFields()}
                <button type="submit" className={BTN}>
                  Add
                </button>
              </div>
            </form>
          </div>

          <form id="launch" action={launchTemplate} className="mt-5 scroll-mt-24 rounded-xl border border-border bg-surface p-4">
            <input type="hidden" name="template_id" value={current.id} />
            <h3 className="text-[15px] font-bold text-ink">Launch</h3>
            <p className="mt-0.5 text-xs text-ink-soft">
              Adds these tasks to Due, dated from the launch date{usesEvent ? " or the event you pick" : ""}. Tasks that follow another
              get their due date when that one is done.
              {usesEvent && " Tasks from an event date with no date chosen yet have no due date until you set one."}
            </p>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <input type="date" name="start_date" required defaultValue={today} className={INPUT} aria-label="Launch date" />
              <select name="repeat" defaultValue="" className={INPUT} aria-label="Repeat">
                <option value="">Launch once</option>
                {Object.entries(REPEATS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              {usesEvent && (
                <select name="event_id" required defaultValue="" className={INPUT} aria-label="Event">
                  <option value="" disabled>
                    Pick an event
                  </option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                      {eventOn(e) ? ` (${eventOn(e)})` : ""}
                    </option>
                  ))}
                </select>
              )}
              <div className="w-72">
                <ClientPicker accounts={accounts} people={false} placeholder="Client (optional)" />
              </div>
              <button type="submit" disabled={(items ?? []).length === 0} className={`${BTN} disabled:opacity-50`}>
                Launch
              </button>
            </div>
          </form>

          {(repeats ?? []).length > 0 && (
            <div className="mt-4 rounded-xl border border-border bg-surface p-4">
              <h3 className="text-[15px] font-bold text-ink">Repeating launches</h3>
              <ul className="mt-2 divide-y divide-border-soft text-sm">
                {(repeats ?? []).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-ink">
                      {r.recurrence === "weekly"
                        ? `Every ${new Date(`${r.next_date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`
                        : `${r.recurrence === "yearly" ? "Yearly" : r.recurrence === "quarterly" ? "Quarterly" : "Monthly"} on day ${r.month_day}`}
                      <span className="text-ink-faint">
                        {" "}
                        · next {new Date(`${r.next_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                        {r.client_account_id && accounts.find((a) => a.id === r.client_account_id) ? ` · ${accounts.find((a) => a.id === r.client_account_id)?.name}` : ""}
                        {r.event_id && events.find((e) => e.id === r.event_id) ? ` · ${events.find((e) => e.id === r.event_id)?.title}` : ""}
                      </span>
                    </span>
                    <form action={stopTemplateRepeat}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                        Stop repeating
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(launches ?? []).length > 0 && (
            <div className="mt-4 rounded-xl border border-border bg-surface p-4">
              <h3 className="text-[15px] font-bold text-ink">Launches</h3>
              <p className="mt-0.5 text-xs text-ink-soft">
                Changes to the template apply to its next launch. To apply them to a launch already made, update it: its open tasks are archived and made again from
                the template with the same launch date, event and client. Done tasks stay.
              </p>
              <ul className="mt-2 divide-y divide-border-soft text-sm">
                {(launches ?? []).map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-ink">
                      {shortYmd(l.start_date)}
                      <span className="text-ink-faint">
                        {" "}
                        · {openIn(l.id)} open, {doneIn(l.id)} done
                        {l.client_account_id && accounts.find((a) => a.id === l.client_account_id) ? ` · ${accounts.find((a) => a.id === l.client_account_id)?.name}` : ""}
                        {l.event_id && events.find((e) => e.id === l.event_id) ? ` · ${events.find((e) => e.id === l.event_id)?.title}` : ""}
                        {l.repeat_id ? " · repeat" : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <form action={refreshLaunch}>
                        <input type="hidden" name="id" value={l.id} />
                        <button type="submit" className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-ink-soft hover:text-ink">
                          Update to this template
                        </button>
                      </form>
                      {openIn(l.id) > 0 && (
                        <form action={archiveLaunch}>
                          <input type="hidden" name="id" value={l.id} />
                          <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                            Archive open tasks
                          </button>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form action={deleteTemplate} className="mt-3 text-right">
            <input type="hidden" name="id" value={current.id} />
            <button type="submit" className="text-xs font-semibold text-danger hover:underline">
              Delete template
            </button>
          </form>
        </div>
      )}
    </div>
    </>
  );
}
