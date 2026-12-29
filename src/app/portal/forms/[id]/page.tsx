import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseFields } from "@/lib/clientService";
import { submitIntake } from "../actions";

export const metadata: Metadata = { title: "Intake form | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink";

// An intake form for a client to fill in (and change later). Staff see a
// client's with ?as=<account id>, and can fill it in for them.
export default async function IntakeFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ as?: string; sent?: string; error?: string }>;
}) {
  const { id } = await params;
  const { as, sent, error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("role, client_account_id").eq("id", user.id).single();
  const isStaff = me?.role === "dev" || me?.role === "dev_admin";
  const accountId = isStaff ? (/^[0-9a-f-]{36}$/i.test(as ?? "") ? as! : null) : me?.client_account_id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/portal");
  const db = createAdminClient();
  const { data: intake } = await db.from("intake_forms").select("*").eq("id", id).maybeSingle();
  if (!intake || (!intake.active && !isStaff)) redirect("/portal");
  const { data: response } = accountId
    ? await db.from("intake_responses").select("answers, submitted_at").eq("form_id", id).eq("client_account_id", accountId).maybeSingle()
    : { data: null };
  const answers = (response?.answers as Record<string, string | boolean>) ?? {};
  const fields = parseFields(intake.fields);
  const back = isStaff ? (accountId ? `/portal?as=${accountId}` : `/dashboard/intake?form=${id}`) : "/portal";

  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-2xl">
        <Link href={back} className="text-sm font-medium text-accent">
          &larr; Back
        </Link>
        {isStaff && (
          <div className="mt-4 rounded-lg border border-accent-soft bg-accent-soft/40 px-4 py-2.5 text-sm font-semibold text-accent">
            {accountId ? "Filling this in for the client. Saving it doesn't email anyone." : "A preview of the form."}
          </div>
        )}
        <h1 className="mt-3 font-display text-2xl font-bold text-ink">{intake.title}</h1>
        {intake.description && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{intake.description}</p>}
        {sent && (
          <div className="mt-4 rounded-lg border border-success/30 bg-success-soft px-4 py-2.5 text-sm font-semibold text-success">
            Thank you! Your answers are saved. You can change them here any time.
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
            Please answer &ldquo;{error}&rdquo;.
          </div>
        )}
        <form action={submitIntake} className="mt-5 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
          <input type="hidden" name="form_id" value={id} />
          {isStaff && accountId && <input type="hidden" name="as" value={accountId} />}
          {fields.map((f) => {
            const name = `f_${f.id}`;
            const value = answers[f.id];
            return (
              <div key={f.id} className="flex flex-col gap-1.5">
                {f.type === "checkbox" ? (
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" name={name} defaultChecked={value === true} required={f.required} className="mt-0.5" />
                    <span>
                      {f.label}
                      {f.required && <span className="text-danger"> *</span>}
                    </span>
                  </label>
                ) : (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold text-ink">
                      {f.label}
                      {f.required && <span className="text-danger"> *</span>}
                    </span>
                    {f.type === "long" ? (
                      <textarea name={name} rows={4} defaultValue={typeof value === "string" ? value : ""} required={f.required} className={INPUT} />
                    ) : f.type === "select" ? (
                      <select name={name} defaultValue={typeof value === "string" ? value : ""} required={f.required} className={INPUT}>
                        <option value="">Choose one</option>
                        {(f.options ?? []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={f.type === "date" ? "date" : "text"}
                        name={name}
                        defaultValue={typeof value === "string" ? value : ""}
                        required={f.required}
                        className={INPUT}
                      />
                    )}
                  </label>
                )}
                {f.help && <span className="text-xs text-ink-faint">{f.help}</span>}
              </div>
            );
          })}
          {fields.length === 0 && <p className="text-sm text-ink-faint">This form has no questions yet.</p>}
          <div>
            <button
              type="submit"
              disabled={isStaff && !accountId}
              className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {response ? "Save changes" : "Send"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
