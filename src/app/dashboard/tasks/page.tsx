import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPage, shortDay, todayISO } from "@/lib/staff";
import { addTask, deleteTask, setTaskDone, updateTask } from "./actions";

export const metadata: Metadata = { title: "My Tasks | OTC Setup with Josie" };

const VIEWS = [
  ["upcoming", "Upcoming"],
  ["overdue", "Overdue"],
  ["completed", "Completed"],
  ["recurring", "Recurring"],
] as const;
type View = (typeof VIEWS)[number][0];
const RECUR_LABEL: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };
const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";

// Tasks > My Tasks: your to-dos, as Upcoming, Overdue, Completed and
// Recurring. The tab is in the address (?view=).
export default async function MyTasksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaffPage();
  const raw = (await searchParams).view;
  const view: View = VIEWS.some(([k]) => k === raw) ? (raw as View) : "upcoming";
  const supabase = await createClient();
  const [{ data: tasks }, { data: accounts }] = await Promise.all([
    supabase.from("staff_tasks").select("*").eq("owner_id", me.id).order("due_date", { ascending: true, nullsFirst: false }),
    supabase.from("client_accounts").select("id, name, status").order("name"),
  ]);
  const today = todayISO();
  const open = (tasks ?? []).filter((t) => !t.done_at);
  const lists: Record<View, typeof open> = {
    upcoming: open.filter((t) => !t.due_date || t.due_date >= today),
    overdue: open.filter((t) => t.due_date && t.due_date < today),
    completed: (tasks ?? []).filter((t) => t.done_at).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")).slice(0, 200),
    recurring: open.filter((t) => t.recurrence !== "none"),
  };
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const activeAccounts = (accounts ?? []).filter((a) => a.status !== "completed" && a.status !== "churned");
  const shown = lists[view];

  const clientSelect = (value: string | null) => (
    <select name="client_account_id" defaultValue={value ?? ""} className={INPUT}>
      <option value="">No client</option>
      {activeAccounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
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

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 sm:py-9">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">My Tasks</h1>

      <form action={addTask} className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
        <input name="title" required placeholder="Add a task" className={`${INPUT} min-w-[220px] flex-1`} />
        <input type="date" name="due_date" defaultValue={today} className={INPUT} aria-label="Due date" />
        {recurSelect("none")}
        {clientSelect(null)}
        <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
      </form>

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
            {key !== "completed" && lists[key].length > 0 && (
              <span
                className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-caption text-[10px] font-bold ${
                  key === "overdue" ? "bg-danger text-white" : "bg-bg text-ink-soft"
                }`}
              >
                {lists[key].length}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="mt-6 text-sm text-ink-faint">
          {view === "overdue"
            ? "Nothing overdue."
            : view === "completed"
              ? "Nothing completed yet."
              : view === "recurring"
                ? "No repeating tasks. Pick how often when you add one."
                : "Nothing coming up."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">
          {shown.map((t) => {
            const late = !t.done_at && t.due_date && t.due_date < today;
            return (
              <li key={t.id} className="px-3 py-2.5">
                <div className="flex items-start gap-3">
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
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {t.done_at ? (
                        <span className="text-ink-faint">Done {shortDay(t.done_at)}</span>
                      ) : t.due_date ? (
                        <span className={late ? "font-semibold text-danger" : "text-ink-soft"}>
                          {late ? "Was due" : "Due"} {t.due_date === today ? "today" : shortDay(t.due_date)}
                        </span>
                      ) : (
                        <span className="text-ink-faint">No due date</span>
                      )}
                      {t.recurrence !== "none" && (
                        <span className="rounded-full bg-accent-soft px-2 py-px font-semibold text-accent">{RECUR_LABEL[t.recurrence]}</span>
                      )}
                      {t.client_account_id && accountName.get(t.client_account_id) && (
                        <Link href={`/dashboard/clients/${t.client_account_id}`} className="text-accent hover:underline">
                          {accountName.get(t.client_account_id)}
                        </Link>
                      )}
                    </div>
                    {t.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{t.notes}</p>}
                  </div>
                  <details className="relative shrink-0">
                    <summary className="cursor-pointer list-none rounded-md px-2 py-0.5 text-xs font-semibold text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
                      Edit
                    </summary>
                    <div className="absolute right-0 z-20 mt-1 w-80 rounded-xl border border-border bg-surface p-3 shadow-lg">
                      <form action={updateTask} className="flex flex-col gap-2">
                        <input type="hidden" name="id" value={t.id} />
                        <input name="title" defaultValue={t.title} required className={INPUT} />
                        <input type="date" name="due_date" defaultValue={t.due_date ?? ""} className={INPUT} aria-label="Due date" />
                        {recurSelect(t.recurrence)}
                        {clientSelect(t.client_account_id)}
                        <textarea name="notes" defaultValue={t.notes} rows={3} placeholder="Notes" className={INPUT} />
                        <button type="submit" className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white">
                          Save
                        </button>
                      </form>
                      <form action={deleteTask} className="mt-2 text-right">
                        <input type="hidden" name="id" value={t.id} />
                        <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                          Delete task
                        </button>
                      </form>
                    </div>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {view === "recurring" && shown.length > 0 && (
        <p className="mt-2 text-xs text-ink-faint">Completing a repeating task adds the next one.</p>
      )}
    </main>
  );
}
