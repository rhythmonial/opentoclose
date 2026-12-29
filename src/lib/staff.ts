import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// The signed-in staff member (dev or dev_admin), for staff pages and actions.
// Pages redirect anyone else; actions get null.
export async function staffUser(): Promise<{ id: string; role: string; isDev: boolean } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev" && me?.role !== "dev_admin") return null;
  return { id: user.id, role: me.role, isDev: me.role === "dev" };
}

export async function requireStaffPage(devOnly = false) {
  const me = await staffUser();
  if (!me) redirect("/login");
  if (devOnly && !me.isDev) redirect("/dashboard");
  return me;
}

// Dates the way the dashboard shows them (Eastern time).
export const TZ = "America/New_York";
export const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
export const shortDay = (d: string | null | undefined) =>
  d
    ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-US", {
        timeZone: TZ,
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
export const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

// A date and time typed in Eastern time ("2026-12-29T10:00") as an instant.
export function easternToISO(local: string): string {
  const guess = new Date(`${local}:00Z`);
  if (Number.isNaN(guess.getTime())) return new Date().toISOString();
  // What Eastern time reads at that UTC instant, and the gap between them.
  const shown = new Date(guess.toLocaleString("en-US", { timeZone: TZ }) + " UTC");
  return new Date(guess.getTime() + (guess.getTime() - shown.getTime())).toISOString();
}
