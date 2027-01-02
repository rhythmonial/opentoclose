"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";

const UUID = /^[0-9a-f-]{36}$/i;
const BILLING = ["one_time", "monthly", "hourly", "yearly"];

// The fields of a service from its form. A blank price or hours is none.
function fields(form: FormData) {
  const num = (k: string) => {
    const v = String(form.get(k) ?? "").replace(/[$,\s]/g, "");
    const n = Number(v);
    return v === "" || !Number.isFinite(n) || n < 0 ? null : n;
  };
  const price = num("price");
  const billing = String(form.get("billing") ?? "");
  return {
    name: String(form.get("name") ?? "").trim().slice(0, 200),
    description: String(form.get("description") ?? "").trim().slice(0, 2000),
    price_cents: price === null ? null : Math.round(price * 100),
    billing: BILLING.includes(billing) ? billing : "one_time",
    hours: num("hours"),
  };
}

async function dev() {
  const me = await staffUser();
  return me?.isDev ? createClient() : null;
}

export async function createService(form: FormData) {
  const supabase = await dev();
  const f = fields(form);
  if (!supabase || !f.name) return;
  const { count } = await supabase.from("services").select("id", { count: "exact", head: true });
  await supabase.from("services").insert({ ...f, sort_order: count ?? 0 });
  revalidatePath("/dashboard/services");
}

export async function saveService(form: FormData) {
  const supabase = await dev();
  const id = String(form.get("id") ?? "");
  const f = fields(form);
  if (!supabase || !UUID.test(id) || !f.name) return;
  await supabase.from("services").update(f).eq("id", id);
  revalidatePath("/dashboard/services");
}

export async function setServiceActive(form: FormData) {
  const supabase = await dev();
  const id = String(form.get("id") ?? "");
  if (!supabase || !UUID.test(id)) return;
  await supabase.from("services").update({ active: form.get("active") === "1" }).eq("id", id);
  revalidatePath("/dashboard/services");
}

// Swap a service with the one above or below it.
export async function moveService(form: FormData) {
  const supabase = await dev();
  const id = String(form.get("id") ?? "");
  const dir = form.get("dir") === "up" ? -1 : 1;
  if (!supabase || !UUID.test(id)) return;
  const { data: rows } = await supabase.from("services").select("id").order("sort_order").order("created_at");
  const list = (rows ?? []).map((r) => r.id);
  const i = list.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((sid, n) => supabase.from("services").update({ sort_order: n }).eq("id", sid)));
  revalidatePath("/dashboard/services");
}

export async function deleteService(form: FormData) {
  const supabase = await dev();
  const id = String(form.get("id") ?? "");
  if (!supabase || !UUID.test(id)) return;
  await supabase.from("services").delete().eq("id", id);
  revalidatePath("/dashboard/services");
}
