"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";

// Recent payments: checked off, it leaves the dashboard (not Payments).
export async function hideDashboardPayment(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("id") ?? "");
  if (!me?.isDev || !/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.from("contact_payments").update({ dashboard_hidden_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/dashboard");
}
