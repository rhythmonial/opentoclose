import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { shortDay } from "@/lib/staff";

// On a client's setup page: the intake forms for them to fill in (staff
// turn them on in Clients > Intake Forms). Nothing shows when there are none.
export async function IntakeFormsCard({ accountId, viewAs }: { accountId: string | null; viewAs?: string | null }) {
  if (!accountId) return null;
  const db = createAdminClient();
  const [{ data: forms }, { data: responses }] = await Promise.all([
    db.from("intake_forms").select("id, title").eq("active", true).order("created_at"),
    db.from("intake_responses").select("form_id, submitted_at").eq("client_account_id", accountId),
  ]);
  if (!forms?.length) return null;
  const sent = new Map((responses ?? []).map((r) => [r.form_id, r.submitted_at]));
  const todo = forms.filter((f) => !sent.has(f.id)).length;
  return (
    <section className="rounded-xl border border-border bg-surface px-4 py-3.5">
      <h2 className="text-[15px] font-bold text-ink">
        Intake forms{" "}
        {todo > 0 && (
          <span className="ml-1 rounded-full bg-danger px-2 py-px align-middle font-caption text-[10px] font-bold text-white">{todo} to do</span>
        )}
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {forms.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 text-sm">
            <Link href={`/portal/forms/${f.id}${viewAs ? `?as=${viewAs}` : ""}`} className="font-semibold text-accent hover:underline">
              {f.title}
            </Link>
            <span className="text-xs text-ink-faint">{sent.has(f.id) ? `Sent ${shortDay(sent.get(f.id))}` : "Not filled in yet"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
