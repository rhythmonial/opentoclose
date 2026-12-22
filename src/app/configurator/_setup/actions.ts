"use server";

import { configuratorAccount } from "@/lib/configuratorAccount";
import { syncReportLessonStatus } from "@/lib/reportLessonStatus";
import { HEALTH_STEP_KEY } from "@/lib/healthNumbers";

// Lessons with a checklist.
const STEPS = new Set(["document_setup", "report_checklist"]);

// Checks (or unchecks) one item on a setup lesson's checklist.
export async function setSetupCheck(
  accountId: string | null,
  stepKey: string,
  key: string,
  checked: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!STEPS.has(stepKey)) return { ok: false, error: "Unknown lesson." };
  const { supabase, accountId: account } = await configuratorAccount(accountId);
  if (!account) return { ok: false, error: "Not signed in." };
  const id = String(key).slice(0, 400);
  const { data } = await supabase
    .from("client_setup_checks")
    .select("checked")
    .eq("client_account_id", account)
    .eq("step_key", stepKey)
    .maybeSingle();
  const now = new Set(data?.checked ?? []);
  if (checked) now.add(id);
  else now.delete(id);
  const { error } = await supabase.from("client_setup_checks").upsert(
    {
      client_account_id: account,
      step_key: stepKey,
      checked: [...now].slice(-5000),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "client_account_id,step_key" },
  );
  if (!error && stepKey === "report_checklist") await syncReportLessonStatus(account);
  return error ? { ok: false, error: error.message } : { ok: true };
}

// Report Checklist (staff): strikes a to-do off the plan, or puts it back.
export async function setReportSkip(accountId: string, key: string, skipped: boolean): Promise<{ ok: boolean; error?: string }> {
  const { supabase, accountId: account, isStaff } = await staffAccount(accountId);
  if (!account || !isStaff) return { ok: false, error: "Only staff can change the plan." };
  const id = String(key).slice(0, 400);
  const { data } = await supabase
    .from("client_setup_checks")
    .select("skipped")
    .eq("client_account_id", account)
    .eq("step_key", "report_checklist")
    .maybeSingle();
  const now = new Set(data?.skipped ?? []);
  if (skipped) now.add(id);
  else now.delete(id);
  const { error } = await supabase.from("client_setup_checks").upsert(
    { client_account_id: account, step_key: "report_checklist", skipped: [...now], updated_at: new Date().toISOString() },
    { onConflict: "client_account_id,step_key" },
  );
  if (!error) await syncReportLessonStatus(account);
  return error ? { ok: false, error: error.message } : { ok: true };
}

// Report Checklist (staff): the note under a to-do (empty removes it).
export async function setReportNote(accountId: string, key: string, note: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, accountId: account, isStaff } = await staffAccount(accountId);
  if (!account || !isStaff) return { ok: false, error: "Only staff can write notes." };
  const id = String(key).slice(0, 400);
  const { data } = await supabase
    .from("client_setup_checks")
    .select("notes")
    .eq("client_account_id", account)
    .eq("step_key", "report_checklist")
    .maybeSingle();
  const notes = { ...((data?.notes ?? {}) as Record<string, string>) };
  const text = String(note).replace(/\r\n/g, "\n").slice(0, 5000);
  if (text.trim()) notes[id] = text;
  else delete notes[id];
  const { error } = await supabase.from("client_setup_checks").upsert(
    { client_account_id: account, step_key: "report_checklist", notes, updated_at: new Date().toISOString() },
    { onConflict: "client_account_id,step_key" },
  );
  return error ? { ok: false, error: error.message } : { ok: true };
}

// Health Analysis (staff): saves one Start or End number.
export async function setHealthNumber(
  accountId: string,
  field: string,
  which: "start" | "end",
  value: string,
): Promise<{ ok: boolean; error?: string }> {
  const { supabase, accountId: account, isStaff } = await staffAccount(accountId);
  if (!account || !isStaff) return { ok: false, error: "Only staff can fill these in." };
  if (which !== "start" && which !== "end") return { ok: false, error: "Unknown column." };
  const id = `${which}:${String(field).slice(0, 100)}`;
  const { data } = await supabase
    .from("client_setup_checks")
    .select("notes")
    .eq("client_account_id", account)
    .eq("step_key", HEALTH_STEP_KEY)
    .maybeSingle();
  const notes = { ...((data?.notes ?? {}) as Record<string, string>) };
  const text = String(value).trim().slice(0, 100);
  if (text) notes[id] = text;
  else delete notes[id];
  const { error } = await supabase.from("client_setup_checks").upsert(
    { client_account_id: account, step_key: HEALTH_STEP_KEY, notes, updated_at: new Date().toISOString() },
    { onConflict: "client_account_id,step_key" },
  );
  if (!error) await syncReportLessonStatus(account);
  return error ? { ok: false, error: error.message } : { ok: true };
}

async function staffAccount(accountId: string) {
  const { supabase, user, accountId: account } = await configuratorAccount(accountId);
  if (!user) return { supabase, accountId: null, isStaff: false };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return { supabase, accountId: account, isStaff: profile?.role === "dev" || profile?.role === "dev_admin" };
}
