import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayISO } from "@/lib/staff";
import { easternYmd } from "@/lib/audits";

// Each client support question waiting on us is a task on the owner's (the
// dev's) list, due the day it came in. Closing the question (here or from
// the task) completes it; a client reply reopens it, due that day.
export async function ensureSupportTasks() {
  const db = createAdminClient();
  const [{ data: tickets }, { data: tasks }, { data: dev }] = await Promise.all([
    db.from("support_tickets").select("id, client_id, subject, status, updated_at"),
    db.from("staff_tasks").select("id, support_ticket_id, done_at").not("support_ticket_id", "is", null),
    db.from("profiles").select("id").eq("role", "dev").order("created_at").limit(1).maybeSingle(),
  ]);
  if (!dev || !tickets?.length) return;
  const taskOf = new Map((tasks ?? []).map((t) => [t.support_ticket_id!, t]));
  const openIds = tickets.filter((t) => t.status === "open").map((t) => t.client_id);
  const { data: clients } = openIds.length
    ? await db.from("profiles").select("id, client_account_id").in("id", openIds)
    : { data: [] };
  const accountOf = new Map((clients ?? []).map((c) => [c.id, c.client_account_id]));
  const today = todayISO();
  for (const t of tickets) {
    const task = taskOf.get(t.id);
    if (t.status === "open") {
      const account = accountOf.get(t.client_id) ?? null;
      if (!task) {
        await db.from("staff_tasks").insert({
          owner_id: dev.id,
          title: `Support: ${t.subject || "a client question"}`.slice(0, 300),
          due_date: easternYmd(t.updated_at) || today,
          recurrence: "none",
          client_account_id: account,
          link: account ? `/dashboard/clients/${account}` : "/dashboard/setups",
          support_ticket_id: t.id,
        });
      } else if (task.done_at) {
        await db.from("staff_tasks").update({ done_at: null, due_date: easternYmd(t.updated_at) || today }).eq("id", task.id);
      }
    } else if (t.status === "closed" && task && !task.done_at) {
      await db.from("staff_tasks").update({ done_at: new Date().toISOString() }).eq("id", task.id);
    }
  }
}
